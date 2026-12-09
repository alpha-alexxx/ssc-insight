# Journal

Mode: Operate. Scope: /journal and its route-local editor, rail and Insights panel.
Audience: signed-in students recording a day privately, often after studying, on phones and desktops.

## Direction contract

THESIS: Editorial Workbench — writing owns 80% of the wide workspace while a compact Side Dossier takes the remaining 20%, keeping Daily Check-in, Today's Question, and Archive & Letters reachable beside the editor. The 4:1 split follows the journal container at 960px and above.

OWN-WORLD: Inherit the current app's semantic OKLCH palettes (all six themes, light and dark), Roboto body, Poppins headings, and Hairline controls (`SegmentedControl`, `Button`, `Slider`, `Textarea`, `TrendChart`, `ActivityHeatmap`). Use `card` for paper surfaces, `background` for the recessed desk, `foreground` for words, `muted-foreground` for captions, `primary` for active selection and focus, and `border` for crisp 1px hairlines. No global theme changes.

STORY: Open today's Paper Sheet, write with live save status, check in on mood/rating or answer today's question in the adjacent Side Dossier, open its future-letter dialog, or jump to past dates/memories. Closing the letter dialog retains its in-memory draft. Switch to Insights without losing the live document.

FIRST VIEWPORT: Hairline masthead with Journal heading, inline privacy disclosure popover, and Write / Insights `SegmentedControl`. Wide containers: framed Paper Sheet (dateline stepper, save status pill, Save now, OverType canvas, word/character footer) beside the compact Side Dossier (Daily Check-in, Today's Question, future-letter action, and Find a day / On this day / Your letters). Narrow containers move the dossier below the sheet; phones stack its cards, with Dates & letters collapsed. The signature interaction is the continuous document surviving a switch to its history.

FORM: User-selected Editorial Workbench (seed:7373ffae1dbda158, surface/operate, code-led). Inherited visual system; Hairline component grammar.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints

Existing encryption, save queue, conflict behavior and privacy boundaries remain authoritative. Store Markdown source in thoughts, with the same 20,000-character ceiling. No uploads, automatic external media requests, local journal storage or AI writing features. All capture content is synthetic QA data; screenshots are development evidence, not shipping assets.
