# Journal

Mode: Operate. Scope: /journal and its route-local editor, rail and Insights panel.
Audience: signed-in students recording a day privately, often after studying, on phones and desktops.

## Direction contract

THESIS: Editorial Workbench — writing owns the primary Paper Sheet while a structured 320px Side Dossier keeps Daily Check-in, Today's Question, and Archive & Letters immediately reachable without scrolling past the editor.

OWN-WORLD: Inherit the current app's semantic OKLCH palettes (all six themes, light and dark), Roboto body, Poppins headings, and Hairline controls (`SegmentedControl`, `Button`, `Slider`, `Textarea`, `TrendChart`, `ActivityHeatmap`). Use `card` for paper surfaces, `background` for the recessed desk, `foreground` for words, `muted-foreground` for captions, `primary` for active selection and focus, and `border` for crisp 1px hairlines. No global theme changes.

STORY: Open today's Paper Sheet, write with live save status, check in on mood/rating or answer today's question in the adjacent Side Dossier, seal a future letter below the sheet, or jump to past dates/memories. Switch to Insights without losing the live document.

FIRST VIEWPORT: Hairline masthead with Journal heading, inline privacy disclosure popover, and Write / Insights `SegmentedControl`. Desktop: framed Paper Sheet (dateline stepper, save status pill, Save now, OverType canvas, word/character footer, and collapsible future letter) beside a 320px Side Dossier (Daily Check-in, Today's Question, and Find a day / On this day / Your letters). Mobile: Paper Sheet first, then Check-in and Question, with Dates & letters collapsed. The signature interaction is the continuous document surviving a switch to its history.

FORM: User-selected Editorial Workbench (seed:7373ffae1dbda158, surface/operate, code-led). Inherited visual system; Hairline component grammar.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints

Existing encryption, save queue, conflict behavior and privacy boundaries remain authoritative. Store Markdown source in thoughts, with the same 20,000-character ceiling. No uploads, automatic external media requests, local journal storage or AI writing features. All capture content is synthetic QA data; screenshots are development evidence, not shipping assets.
