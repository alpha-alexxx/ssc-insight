import {
  txt,
  rect,
  line,
  dot,
  ring,
  orbits,
  sketch,
  placed,
  goal,
  today,
  vars,
  themes,
  render,
} from "./art.mjs";
export const concepts = "05-product-design/screen-concepts/";
export const views = ["dashboard", "goals", "journal", "today", "landing", "sign-in"];
export function layout(view, t) {
  const v = vars(t),
    { foreground: ink, background: bg, card, primary: p, border: b, accent, sidebar } = v,
    muted = v["muted-foreground"],
    on = v["primary-foreground"];
  const mobile = view === "today";
  let w = mobile ? 390 : 1060,
    h = mobile ? 828 : 652;
  const label = (x, y, str, size = 14, weight = 400, color = ink, align) =>
    txt(x, y, size, str, weight, color, align);
  const button = (x, y, width, str, height = 36) =>
    rect(x, y, width, height, p, 8) +
    label(x + width / 2, y + height / 2 + 5, str, 14, 500, on, "middle");
  const panel = (x, y, a, j) => rect(x, y, a, j, card, 12, b);
  const task = (x, y, s, done) =>
    rect(x, y - 15, 18, 18, done ? p : "none", 6, done ? p : muted) +
    (done
      ? `<path d="M${x + 4} ${y - 6}l4 4 6 -8" fill="none" stroke="${on}" stroke-width="1.8"/>`
      : "") +
    label(x + 32, y, s, 15, 400, done ? muted : ink);
  const tasks = [
    "Pick a street corner",
    "Pack a pencil and sketchbook",
    "Block in the roofline",
    today,
  ];
  const form = (x, y, a, k, value) =>
    label(x, y, k, 14, 500) +
    rect(x, y + 11, a, 39, bg, 8, v.input) +
    label(x + 13, y + 36, value, 15);
  let s = rect(0, 0, w, h, bg);
  if (mobile) {
    s +=
      placed("horizontal", 24, 34, 137, t) +
      dot(342, 47, 19, accent) +
      label(342, 52, "AR", 13, 500, ink, "middle") +
      label(24, 128, "Today", 31, 600) +
      label(24, 159, "Sunday, 14 June", 16, 400, muted) +
      panel(20, 191, 350, 155) +
      ring(98, 269, 46, 0.75, p, accent, 8) +
      label(98, 275, "75%", 19, 600, ink, "middle") +
      label(170, 259, "3 of 4 tasks", 20, 600) +
      label(170, 286, "One sketch a week", 15, 400, muted) +
      label(24, 407, "My tasks", 18, 600) +
      tasks
        .map(
          (str, i) =>
            task(26, 456 + 53 * i, str, i < 3) + line(24, 474 + 53 * i, 366, 474 + 53 * i, b),
        )
        .join("") +
      button(24, 681, 342, "Add task", 46) +
      line(0, 756, 390, 756, b) +
      ["Today", "Goals", "Journal", "Insights"]
        .map((a, i) => label(50 + 96 * i, 798, a, 14, i ? 400 : 600, i ? muted : p, "middle"))
        .join("");
  } else if (view === "landing") {
    s +=
      placed("horizontal", 53, 40, 164, null, null, ink) +
      label(658, 61, "Features", 15) +
      label(772, 61, "About", 15) +
      button(893, 37, 110, "Sign in") +
      line(48, 106, 1012, 106, b) +
      ["Turn a personal", "goal into something", "you can do today."]
        .map((a, i) => label(50, 233 + 61 * i, a, 48, 600))
        .join("") +
      label(53, 420, "Plan your day, track your progress and reflect", 20, 400, muted) +
      label(53, 448, "on what matters.", 20, 400, muted) +
      button(53, 504, 180, "Plan my first goal", 44) +
      orbits(815, 350, 199, 89, 4, p, 0.9) +
      sketch(630, 226, 354, ink);
  } else if (view === "sign-in") {
    s +=
      rect(0, 0, 512, h, sidebar) +
      placed("horizontal", 48, 46, 164, t) +
      sketch(61, 160, 389, ink) +
      label(63, 497, "One sketch a week.", 30, 600) +
      label(63, 533, "A city sketchbook in twelve weeks.", 18, 400, muted) +
      label(618, 218, "Welcome back", 30, 600) +
      label(618, 258, "Sign in to open your workspace.", 17, 400, muted) +
      form(618, 330, 320, "Email address", "alex@example.com") +
      button(618, 402, 320, "Continue", 42);
  } else {
    s +=
      rect(0, 0, 210, h, sidebar) +
      placed("horizontal", 24, 35, 150, t) +
      line(210, 0, 210, h, b) +
      ["Today", "Goals", "Tasks", "Habits", "Progress", "Journal", "Insights"]
        .map((k, i) => {
          let sel = { dashboard: 0, goals: 1, journal: 5 }[view] === i;
          return (
            (sel ? rect(13, 105 + i * 43, 184, 35, accent, 8) : "") +
            `<g transform="translate(26 ${115 + i * 43})" fill="none" stroke="${sel ? p : muted}" stroke-width="1.5" stroke-linejoin="round"><path d="${["M0 7L8 0L16 7V16H0ZM6 16V10H10V16", "M2 17V1H14L11 5L14 9H2", "M0 4L3 7L7 2M9 5H17M0 12L3 15L7 10M9 13H17", "M2 7A7 7 0 1 1 4 14M2 2V8H8", "M1 16V10M7 16V6M14 16V0", "M2 1H15V16H2ZM5 1V16", "M0 14L6 6L10 10L16 2M10 2H16V8"][i]}"/></g>` +
            label(58, 128 + i * 43, k, 14, sel ? 500 : 400, sel ? ink : muted)
          );
        })
        .join("") +
      dot(40, 599, 18, accent) +
      label(40, 604, "AR", 12, 600, ink, "middle") +
      label(72, 605, "Alex Rivera", 14, 500) +
      label(250, 61, "Sunday, 14 June", 14, 400, muted) +
      label(
        250,
        113,
        view === "goals" ? "Edit goal" : view === "journal" ? "Journal" : "Today",
        30,
        600,
      );
    if (view === "dashboard") {
      s +=
        button(901, 79, 115, "Add task") +
        panel(250, 150, 766, 177) +
        label(277, 188, "Current goal", 14, 400, muted) +
        label(277, 230, goal, 24, 600) +
        label(277, 277, "8 of 12 sketches complete", 16) +
        ring(909, 239, 56, 8 / 12, p, accent, 10) +
        label(909, 246, "67%", 21, 600, ink, "middle") +
        panel(250, 350, 431, 253) +
        label(274, 390, "Today’s tasks", 18, 600) +
        label(651, 390, "3 / 4", 16, 500, muted, "end") +
        tasks.map((a, i) => task(275, 437 + i * 44, a, i < 3)).join("") +
        panel(702, 350, 314, 253) +
        label(728, 390, "Time spent sketching", 17, 600) +
        label(728, 425, "145 min this week", 15, 400, muted) +
        [15, 25, 10, 30, 20, 15, 30]
          .map(
            (n, i) =>
              rect(732 + i * 37, 552 - n * 3, 21, n * 3, i === 6 ? p : accent, 4) +
              label(742 + i * 37, 577, "MTWTFSS"[i], 13, 400, muted, "middle"),
          )
          .join("");
    } else if (view === "goals") {
      s +=
        panel(250, 150, 766, 456) +
        form(280, 200, 451, "Goal name", goal) +
        form(280, 297, 208, "Number of sketches", "12") +
        form(510, 297, 221, "Frequency", "Once a week") +
        form(280, 394, 451, "Next task", today) +
        line(280, 483, 986, 483, b) +
        button(279, 526, 146, "Save changes") +
        label(460, 550, "Cancel") +
        ring(877, 280, 66, 2 / 3, p, accent, 10) +
        label(877, 288, "8 / 12", 24, 600, ink, "middle") +
        label(877, 395, "4 sketches left", 15, 500, muted, "middle");
    } else
      s +=
        button(898, 79, 118, "New entry") +
        panel(250, 150, 766, 458) +
        label(288, 209, "What worked well this week?", 25, 600) +
        label(
          289,
          257,
          "I went to the market before the stalls opened. With the street still quiet,",
          17,
        ) +
        label(
          289,
          285,
          "I could see how the rooftops fit together. Next time I’ll bring a softer pencil.",
          17,
        ) +
        sketch(427, 318, 381, ink) +
        line(289, 548, 978, 548, b) +
        label(289, 583, "Market Square  /  Sketch 8 of 12", 14, 400, muted) +
        label(978, 583, "Saved", 14, 500, muted, "end");
  }
  return [w, h, s];
}
export async function screens(page) {
  for (let [i, view] of views.entries())
    await render(
      page,
      concepts + view,
      ...layout(
        view,
        themes[
          [
            "graphite-light",
            "blue-light",
            "terracotta-light",
            "violet-dark",
            "graphite-light",
            "graphite-dark",
          ][i]
        ],
      ),
      2,
    );
}
