# Synthetic design review

The design gallery is an **offline review surface**, not a production route and not screen approval. It uses synthetic people, prompts, files, dates and usage values only. It does not read an account, enable an AI provider, call a storage service or prove a durable upload.

## Build and open

```sh
npm ci
npm run preview:design
```

Open `output/design-review/index.html` in a local browser. The page loads local JavaScript, fonts and data-image fixtures through a restrictive Content Security Policy. No app server is needed.

The Ask composer study appears below the shared control samples. Its **Ask palette** buttons select Graphite, Terracotta, Blue, Lime, Violet or Rose; **Light / Dark** changes the current review surface. A separate matrix shows all six palettes in both modes with the same shared shell.

## Ask composer verification

```sh
npm run preview:design
node scripts/review/design/verify-ask.mjs
```

Set `CHROMIUM_PATH` when Chromium is not installed at `/usr/bin/chromium`.

The verifier writes `output/design-review/ask-composer/report.json` and desktop/phone PNG comparisons. It covers 20 default/interaction states and the 12 palette samples, including:

- Chat empty and ready-without-text, Plan Todo with a real `DateRangePicker` range, and Add Mock with no invented scope;
- the usage-only top strip, one bottom mode home, pointer and typed command discovery, match explanations and scope previews;
- one horizontal row of ready/uploading/failed image chips, removal, retry-to-pending without fake success, mixed-evidence disclosure and pending-upload Send blocking;
- focused/long/expanded text, streaming Stop, unconfigured, quota, vision-off and narrow bottom Sheet states;
- desktop and 390/320px coarse-pointer geometry, keyboard/focus restoration, no nested composer scrollers, light/dark, reduced-motion static green beam, and browser/network error capture.

Retry deliberately stops at **Uploading**. The fixture never claims an upload completed, an AI answer arrived, a task applied or a Mock saved. Selecting a command changes synthetic mode/scope state only; it never auto-submits. `@` records a request for the existing Cloud Files entry and does not open an external account.

## Design approval boundary

The shared review shell and gallery do not integrate the proposed composer into production `AskView` or production `PromptComposer`. Explicit human approval of the selected desktop/phone screens is required before production Stages 5–8. A successful fixture run is evidence about layout and synthetic interaction only; it is not proof of live authentication, providers, databases, object storage or mobile Safari.

For a separate local Route reminder: do not point design or review scripts at a deployed account, enable auth bypass against a durable database, or submit real prompts/files.
