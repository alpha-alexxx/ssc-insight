# Application architecture

This guide explains where responsibilities belong in SSC Insight and how the
server and browser cooperate. The [engineering playbook](engineering-playbook.md)
remains the shared contribution standard. Routing, security, persistence, and
domain details remain with their existing guides.

## Change map

| Question                                                             | Start here                                                                         |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| What does this capability decide, and who owns its data?             | The capability's files under `src/features/<capability>`                           |
| How does a browser read or change server state?                      | The feature's `queries.ts`, `client.ts`, and client-safe `contracts.ts`            |
| How does a write enter the server?                                   | The App Router handler, then the feature's `server.ts`                             |
| Where are calculations, score fields, and domain invariants defined? | [Tracker and analytics](tracker-and-analytics.md), then the defining domain module |
| Where are ownership, origin, limits, and private caching enforced?   | [Security](security.md) and the shared `defineRoute` request pipeline              |
| How are data and files stored?                                       | [Data and storage](data-and-storage.md)                                            |

## Ownership and dependency direction

The application is one deployable modular monolith. A feature owns a product
capability rather than a technical layer. It may expose these public files:

- `contracts.ts` holds client-safe data contracts.
- `queries.ts` owns cache keys, reads, and cache invalidation for its records.
- `client.ts` exposes browser operations built on those contracts.
- `server.ts` exposes authenticated server commands and reads.

Files below a feature's `server` directory and all feature tests are private.
Another feature, a route, or a transport may import a public entry, never its
implementation. The route-private workspace shell lives under its App Router
parent because it composes several features. Generic controls live under
`src/components/ui`, cross-feature technical services live under `src/platform`,
shared client UI state lives under `src/stores`, and the public landing
composition stays under `src/components/landing`. Generic UI and stores cannot
depend on a feature; technical platform services may reference public feature
contracts without reaching into feature internals. MCP tool registration is an
explicit transport exception: it may call public commands but cannot reach
feature internals. These rules permit dependencies to point toward shared code
and feature public interfaces. A cycle is not permission to add another
wrapper.

A feature does not import another feature's persistence code to reuse one
query. For example, storage exposes `src/features/storage/server.ts` while its
Prisma file, folder, and share repositories stay private under
`src/features/storage/server/`. Journal route-private utilities compose the
Journal feature and keep local interaction state beside the Today route rather
than in global stores.

## A saved mock attempt

The first feature boundary is under `src/features/attempts`.

1. The form passes a typed input to `useSaveAttempt`. The hook calls the API
   through the shared transport helper.
2. The route authenticates through `defineRoute`, reads bounded JSON, and calls
   `createAttempt` or `replaceAttempt`. It does not choose an exam pattern.
3. The command service resolves a pattern from the verified owner's saved
   settings. It validates the entire input against that pattern before calling
   storage.
4. The Prisma adapter owns record mapping and database predicates. Ownership,
   live-record status, and replacement of subject rows participate in the same
   write.
5. The client validates the successful response against the saved-attempt
   schema. The mutation stores that detail and invalidates all attempt views.
6. The `/add` orchestration then refreshes analytics, planner projections, and
   the workspace summary. Each producer owns its keys and update rule.

HTTP and MCP use the same command service. Their authentication and error
presentation differ, but neither transport chooses validation or ownership
rules.

## Browser state and providers

Server records live in TanStack Query. A feature's query factory is the shared
description of a record's key and fetch. Components request state through hooks
and send commands through mutations. Local form values and review state remain
in their component. A server object is not copied into a global UI store.

Providers follow lifetime:

- The application layout owns theme and other document-wide facilities.
- The workspace layout owns the authenticated session's query cache, exam
  scope, uploads, and AI conversation state because those survive route changes.
- A feature owns coordination shared only by its own screens. A provider goes
  into a route layout only when its state must survive navigation within that
  segment.

Adding context does not make data global. Begin with the smallest lifetimes
that satisfy the interaction, and split a provider when unrelated state would
rerender together.

## Comments and names

Names describe the concept or action. Comments state a contract the code cannot
show locally: the verified source of ownership, atomicity or ordering, why an
exception is safe, or which state a cache change affects. A module comment
should help a caller decide how to use the module. Inline comments explain the
reason for a non-obvious choice. Comments that translate an assignment into
English drift without adding a guarantee.

## Keeping the rules true

Run `npm run architecture`. The custom check rejects private cross-feature
imports and client modules that can reach a server-only module.
Dependency Cruiser rejects new cycles and shared-to-feature imports. Its
recorded baseline contains only older violations. A touched area must remove
its entry, and the baseline may shrink. Regenerating it to accept a new
violation defeats the check.

Use [tests and verification](testing.md) to choose the test boundary. A new
feature becomes the next reference only after its contracts, ownership,
comments, tests, and documentation agree.

[Agent workflow tools](agent-tooling.md) records the external versions used
during this work. They do not enter the application's dependency graph.
