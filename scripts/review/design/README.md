# Ask design review

The gallery mounts the real `AppFrame`, `AskView`, `ChatHistory`,
`PromptComposer`, editor and answer controls. Synthetic parent state supplies
conversation records, provider availability and stream phases; it never reads
an account's AI key, sends a prompt or writes storage. Preview-only panels may
show a local attachment or disabled example, but are not evidence of upload or
command execution. Review the same interactions through the complete shell
before approving a screen.

## Run locally

Use Node 22.20+ and the installed npm dependencies. No account credentials,
Neon database, AI provider or network server is needed.

```sh
npm run preview:design
node scripts/review/design/verify-ask.mjs
```

`verify-ask.mjs` imports `reviewAsk()` into `verify-preview.mjs`; it is not a
magic test runner invoked through Node's flags. Both its standalone launcher
and the full design suite honor `CHROMIUM_PATH` and default to
`/usr/bin/chromium`. Set that variable if Chromium lives elsewhere.

```sh
CHROMIUM_PATH=/path/to/chromium npm run preview:design
CHROMIUM_PATH=/path/to/chromium node scripts/review/design/verify-ask.mjs
CHROMIUM_PATH=/path/to/chromium node scripts/review/design/verify-preview.mjs
```

The offline build enforces the gallery's total transfer budget. Images and
fonts are committed/normal package dependencies, not remote requests. The
shared QueryClient uses seeded synthetic state and disables background account
queries; `file://` cannot accidentally reach an account API. Uncaught runtime
errors and browser-console errors fail the review. Never use account, storage
or provider data from a live session as gallery fixtures.

## Inspect together

- Desktop: 17rem expanded sidebar, zero-width collapsed sidebar, one 56px
  header and a 45rem centered transcript/composer column. The account footer,
  notifications and theme control remain reachable.
- Phone: actual touch/coarse-pointer contexts at 320px and 390px, shared
  navigation Sheet with history, 16px composer text, multiline/expanded input,
  labelled Tools and attached-file selection. Selected tool chips wrap without
  covering Send at 320px. The notification action closes the native Sheet before
  opening the existing non-modal inbox; reopen the Sheet for the account menu.
  Check intrinsic overflow on the children as well as the board boundary.
- Input: arrow focus versus Enter selection, rename, delayed deletion and Undo,
  Shift+Enter newline, Enter send, `@` file access, `/` and Tools commands,
  editor Enter/Escape, regeneration and New chat. Keep its existing tool and
  unsent-draft behavior rather than substituting a gallery-only reset.
- Streaming: connecting, thinking and writing follow the actual phase. The
  isolated writing-composer example shows the opaque green ring with a 1.5px
  apparent thickness, 126-degree sweep and four-second orbit; production still
  suppresses it while busy. The audit measures rendered green pixels in light
  and dark captures rather than trusting a CSS gradient alone, and writes the
  dimensions/counts to `ask-beam-metrics.json`. Stop invokes the same mounted
  workspace callback, recorded locally here; that callback check is not a live
  transport abort. Reduced motion changes the ring to a static border rather
  than delaying the state. Beam rotation is driven by the library's inherited
  custom property on the parent, not a pseudo-element animation; only the
  infinite spin clocks are compared because the finite fade settles at 600ms.
  The composer also carries an explicit application `isolate` layer because
  compiled package styles cannot be trusted to preserve that compositing rule.
- Synthetic review exercises Search and notification UI, not their backend
  results. A request race, inert surrounding DOM, or clipped portaled command
  needs a real component fix rather than a weaker interaction assertion.
- Both light and dark appearances, long history titles, long multiline input,
  attachment and disabled examples. Inspect screenshots and actual layout;
  a bounding box alone does not prove type or clipping.

The standalone review writes `output/design-review/ask-*.png` at the first
viewport's device scale, plus `ask-beam-metrics.json`. The phone captures come
from real touch/coarse-pointer contexts, not later desktop crops. The gallery
feeds the existing Search adapter a hidden trigger just as Ask's hidden shared
header does; it never places a gallery fallback search pill over the phone
header. Use screenshots, measured pixels and the captured interaction assertions
as evidence, not a substitute for visual approval. Existing general component
demonstrations remain outside this Ask-specific pass.

## Limits and recording evidence

Synthetic review cannot prove a real authenticated chat, provider transport,
upload persistence, query cache, database ownership or production font/asset
routing. Those require the relevant disposable-stack browser journey. Label
any failures outside this change separately and keep unrelated pre-existing
pixel findings out of the Ask approval exception list.

Record the resulting evidence in `docs/design/coverage.md` without elevating
screens to approved prematurely. Do not commit a design approval, real user
content, credentials or a generated 800KiB build report as source evidence.
