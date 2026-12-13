import { save } from "./identity.mjs";
export const strategy = [
  ["Purpose", "Help people turn intentions into consistent action."],
  ["Vision", "Make meaningful personal progress part of everyday life."],
  ["Mission", "Bring goals, planning, tracking and reflection together."],
  ["Audience", "Anyone making room for a personal goal alongside everyday tasks."],
  ["Positioning", "A personal productivity workspace for planning a day and learning from it."],
  ["Personality", "Calm, intelligent, practical, contemporary and encouraging."],
];
export const values = [
  ["Clarity", "Name the next action. “Draw the market clock” gives a place to start."],
  ["Consistency", "Make it easy to return after a missed day. Offer a new date."],
  ["Focus", "Give the most useful action the strongest visual weight."],
  ["Self-awareness", "Pair numbers with a question about the experience."],
  ["Growth", "Let a reflection change the next plan. A quieter morning might help."],
];
export const voice = [
  ["Landing headline", "Turn a personal goal into something you can do today."],
  ["Product description", "Plan your day, track your progress and reflect on what matters."],
  ["Empty state", "What would you like to work on today?"],
  ["Task completed", "Done. One step closer."],
  ["Missed task", "Choose another day for this task."],
  ["Weekly reflection", "What worked well this week?"],
  ["Error", "Your changes couldn't be saved. Try again."],
];
export const glossary = [
  ["Goals", "Outcomes with a finish line."],
  ["Today", "The actions scheduled for this day."],
  ["Tasks", "Individual actions you can complete."],
  ["Habits", "Practices you return to regularly."],
  ["Progress", "How far you’ve come. Show units and dates."],
  ["Journal", "Personal entries in your own words."],
  ["Insights", "Patterns you can use to adjust your plan."],
];
export const type = [
  ["Display", "Poppins 600", "48 / 54", "−0.02em"],
  ["Page title", "Poppins 600", "28 / 34", "−0.015em"],
  ["Figure", "Poppins 600", "26 / 32", "Tabular"],
  ["Panel title", "Poppins 600", "16 / 22", "−0.015em"],
  ["Body", "Roboto 400", "14 / 21", "Normal"],
  ["Label", "Roboto 500", "13 / 18", "Normal"],
  ["Caption", "Roboto 400", "12 / 16", "Normal"],
  ["Specification", "System mono", "12 / 18", "Normal"],
];
export const imagery = [
  [
    "Icons",
    "Use the existing icon facade in product UI. Draw supporting symbols on a 24 px grid with a 1.5 px stroke, rounded ends and a two-pixel inset. Give unfamiliar actions a label.",
  ],
  [
    "Paths",
    "Set ellipses at −25°. Offset each by 14–15 units and place one dot on the leading edge. Crop at the outer margin and keep paths clear of copy.",
  ],
  [
    "Illustration",
    "Use open outlines and small details from the goal itself. Keep the same line weight across a scene. Use the palette’s primary colour for the orbits and foreground for the drawing.",
  ],
  [
    "Photography",
    "Choose side light, natural paper, linen and tools in use. Show the detail someone is working on. Clear identifying notes and screens before shooting.",
  ],
  [
    "Surfaces",
    "Reserve paper grain for brand materials. Separate product areas with 1 px rules. Use shadows where one object overlaps another.",
  ],
];
export const system = [
  [
    "Rhythm",
    "Build from 4 px. Space related items by 8 px, panels by 16 or 24 px. Use 16 px gutters on phones and 24 px from 768 px.",
  ],
  [
    "Shape",
    "Use 8 px radii on controls, 10 px on cards and 12 px on panels. Use the elev-pop shadow on floating menus.",
  ],
  [
    "Buttons",
    "Give one action the primary fill. Use secondary for alternatives, ghost for quiet actions and destructive for deletion. Default height is 32 px, compact 28 px and large 36 px.",
  ],
  [
    "Forms",
    "Keep labels visible above fields with a 6 px gap. State the fix next to an invalid field and retain entered text. On phones use 16 px input text and at least 44 px targets.",
  ],
  [
    "Navigation",
    "Use a persistent sidebar on desktop and a short bottom bar on phones. Pair the selected colour with weight and aria-current. Keep names stable between views.",
  ],
  [
    "Dashboard",
    "Lead with one goal, then show today’s actions and a dated summary. Keep total sketches and daily task counts separate. Stack panels on phones.",
  ],
  [
    "Charts",
    "Keep chart-1 through chart-5 in the same order across themes. Pair a series with a label or line style. Include units, a time range and a text summary. Start bars at zero.",
  ],
  [
    "Status",
    "Use success for completion, warning for a decision and destructive for loss. Include a message. Use secondary and foreground for information.",
  ],
  [
    "Waiting and recovery",
    "Match skeletons to the final layout, announce loading once and keep prior data during refresh. Offer a first action when empty. Keep drafts on failure and offer Retry.",
  ],
  [
    "Focus and contrast",
    "Keep a 2 px focus ring and background keyline. Support keyboard use and logical tab order. Target 4.5 to 1 for body copy and 3 to 1 for meaningful graphics.",
  ],
  [
    "Motion",
    "Use 140 ms for feedback, 180 ms to enter, 160 ms to exit and 200 ms for a view change. Remove transitions and moving placeholders with reduced motion.",
  ],
];
export const logoRules = [
  [
    "Construction",
    "A sphere sits inside an offset ring. A rising sweep crosses both forms and ends below the satellite. Preserve the clear gap along both edges of the sweep.",
  ],
  [
    "Clear space",
    "Leave one satellite diameter around the visible mark. On the 512 px symbol this is 50 px. For lettering alone, leave half the height of the capital O.",
  ],
  [
    "Alignment",
    "Centre the stacked artwork as a unit. Align the horizontal mark to the centre of the row. Keep the capital O and Z, spacing and curved underline together.",
  ],
  [
    "Minimum width",
    "Use 144 px stacked, 120 px horizontal, 96 px for lettering and 24 px for the symbol. Use the dedicated favicon at 16 px.",
  ],
  [
    "Colour",
    "Use Graphite light on pale surfaces and the reversed master on dark ones. Use a single ink for stamps and embossing.",
  ],
  [
    "Misuse",
    "Never stretch the lettering, rotate the symbol, rebuild the wordmark in a font, close the orbit gap or place it over busy detail.",
  ],
];
export const writeDocs = () => {
  const list = (a) => a.map(([k, v]) => "### " + k + "\n\n" + v).join("\n\n");
  const doc = (f, title, sections) =>
    save(f + ".md", ["# " + title, ...sections].join("\n\n") + "\n");
  doc("01-strategy/brand-strategy", "Orbit Zone", [
    "**Focus. Track. Reflect. Improve.**",
    "Turn a personal goal into something you can do today.",
    list(strategy),
    "## How the values shape decisions",
    list(values),
    "## Growing the workspace",
    "Use Orbit Zone as the parent name. Describe new tools by the work they enable, such as Projects or Habits. Use the same action, measure and reflection sequence for a savings goal, a reading list or a personal project.",
  ]);
  doc("01-strategy/verbal-identity", "Voice and terminology", [
    "Spell Orbit Zone in title case in prose. Keep the capital O and Z in the drawn wordmark. Use the full tagline on covers and launch graphics.",
    "Use plain verbs and sentence case. State what happened, then offer a next step. Keep celebrations brief. Avoid guilt, urgency and claims about what someone should feel.",
    "## In context",
    list(voice),
    "## Product vocabulary",
    list(glossary),
    "## Editing test",
    "Read the message after a missed week. Replace “You lost your streak!” with “Pick a day to start again.” Match action labels to outcomes, such as “Save goal” and “Goal saved”.",
  ]);
  doc("02-logos/usage", "The Orbit Zone mark", [
    list(logoRules),
    "## Theme versions",
    "Select a palette and mode together. The ring, sphere, sweep, satellite and letters use the primary and neutral tokens of that theme. The dark tile has an enlarged symbol at 16, 32 and 48 px. Use the supplied favicon for browser tabs.",
    "## Motion originals",
    "The [seven original animations](motion/) retain their supplied colours and lettering. Use the static artwork for fixed placements. The offline guide offers still previews and playback on request.",
  ]);
  doc("03-foundations/typography", "Type and hierarchy", [
    "Poppins sets headings, dates and figures. Roboto Variable carries reading and control text. The name is custom vector lettering. Use system monospace for technical values.",
    "| Role | Family and weight | Size / leading in px | Tracking or feature |\n|---|---|---|---|\n" +
      type.map((r) => "| " + r.join(" | ") + " |").join("\n"),
    "Reduce display text to 32 / 38 on phones. Keep form inputs at least 16 px. Prefer 50–75 characters per body line and left alignment for paragraphs. Align changing values with tabular numerals. The source folder includes Latin webfonts and licences.",
  ]);
  doc("04-graphic-language/iconography", "Graphic language", [
    list(imagery),
    "Use the market drawing to show how a real goal can guide a campaign. The progress illustration uses a neutral track and a labelled numerator and denominator. Give informative illustrations a text equivalent. Hide decorative paths from assistive technology.",
  ]);
  doc("05-product-design/design-system", "Orbit Zone product design", [
    "These are stand-alone concept screens using fictional examples. For product implementation follow [DESIGN.md](../../DESIGN.md), [globals.css](../../src/app/globals.css) and the [design review workflow](../../docs/design-workflow.md) in the source project. Reuse Hairline and shadcn controls and the shared icon facade. The kit includes a [token snapshot](../03-foundations/brand-tokens.json).",
    list(system),
  ]);
};
