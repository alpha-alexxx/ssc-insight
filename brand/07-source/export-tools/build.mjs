import { gallery, player, mount } from "./motion.mjs";
import { format, resolveConfig } from "prettier";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import {
  buildIdentity,
  light,
  dark,
  logoSvg,
  read,
  save,
  uri,
  root,
  svg,
  icon,
  signature,
  channels,
  palettes,
  caps,
  themes,
  vars,
} from "./identity.mjs";
import {
  strategy,
  values,
  voice,
  glossary,
  type,
  imagery,
  system,
  logoRules,
  writeDocs,
} from "./copy.mjs";
import { fonts, launch, artwork, preview, mini, book, desc } from "./art.mjs";
import { screens, concepts, views } from "./screens.mjs";
const css = () => read("07-source/export-tools/book.css").toString();
const img = (src, alt = "", cls = "") => `<img class="${cls}" alt="${alt}" src="${src}">`;
const logo = (kind, t, mono) => img(uri(logoSvg(kind, t, mono)), "Orbit Zone " + kind);
const dl = (rows, cls = "") =>
  `<dl class="${cls}">${rows.map(([k, v]) => `<div class="entry"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const pdf = "Orbit-Zone-Brand-Guidelines.pdf";
const names = {
  strategy: "Strategy",
  logo: "Logo",
  colours: "Colours",
  themes: "Themes",
  type: "Type",
  voice: "Voice",
  product: "Product",
  applications: "In use",
  motion: "Motion",
};
const tile = uri(svg(512, 512, icon()));
const grain = uri(
  svg(
    150,
    150,
    '<filter id="n"><feTurbulence baseFrequency=".84" numOctaves="3" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#n)"/>',
  ),
);
const dropdown = Object.entries(names)
  .map(([k, v]) => `<option value="${k}">${v}</option>`)
  .join("");
const links = Object.entries(names)
  .map(([k, v]) => `<a href="#${k}">${v}</a>`)
  .join("");
const down =
  '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 1v12M5 8l5 5 5-5M2 14v4h16v-4"/></svg>';
const assets = [
  ["Stacked logo", "02-logos/master/orbit-zone.svg"],
  ["Master artwork", "02-logos/master/orbit-zone.png"],
  ["Horizontal logo", "02-logos/horizontal/orbit-zone.svg"],
  ["Wordmark", "02-logos/wordmark/orbit-zone.svg"],
  ["Symbol", "02-logos/symbol/orbit-zone.svg"],
  ["Light symbol", "02-logos/monochrome/symbol-white.svg"],
  ["App icon", "06-applications/app-icons/orbit-zone-1024.png"],
  ["Favicon", "02-logos/favicon/favicon.ico"],
  ["Colour variables", "03-foundations/brand-tokens.css"],
  ["Token library", "03-foundations/brand-tokens.json"],
  ["Brand board", "06-applications/brand-board/overview.png"],
  ["A5 cover", "06-applications/journal/cover-a5.svg"],
  ...["post", "story", "portrait", "share"].map((k) => [
    "Social " + k,
    "06-applications/social-media/" + k + ".png",
  ]),
  ...views.map((k) => [caps(k) + " concept", concepts + k + ".svg"]),
];
const mime = {
  svg: "image/svg+xml",
  png: "image/png",
  ico: "image/x-icon",
  json: "application/json",
  css: "text/css",
};
const files = () =>
  assets
    .map(([name, f]) => {
      let ext = f.split(".").pop();
      return `<a download="orbit-zone-${name.toLowerCase().replaceAll(" ", "-")}.${ext}" href="${uri(read(f), mime[ext])}">${name}<small>${ext.toUpperCase()} ↓</small></a>`;
    })
    .join("");
const data = Object.fromEntries(
  Object.entries(themes).map(([k, t]) => [
    k,
    {
      colors: vars(t),
      name: caps(t.name) + " · " + caps(t.mode),
      logo: uri(logoSvg("horizontal", t)),
    },
  ]),
);
function wire(all) {
  const el = (id) => document.getElementById(id);
  let palette = "graphite",
    mode = "light";
  function change() {
    let key = palette + "-" + mode;
    let t = all[key];
    for (let [k, c] of Object.entries(t.colors)) el("live").style.setProperty("--" + k, c);
    el("live-logo").src = t.logo;
    el("get-theme").href = t.logo;
    el("get-theme").download = "orbit-zone-" + key + ".svg";
    el("caption").textContent = t.name;
    el("mode").textContent = mode === "light" ? "Dark mode" : "Light mode";
    document
      .querySelectorAll("[data-palette]")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.palette === palette));
    el("values").innerHTML = [
      "background",
      "foreground",
      "primary",
      "secondary",
      "accent",
      "success",
      "warning",
      "destructive",
      "border",
    ]
      .map(
        (k) =>
          '<div class="data"><i style="background:' +
          t.colors[k] +
          '"></i><b>' +
          k +
          "</b>" +
          t.colors[k].toUpperCase() +
          "</div>",
      )
      .join("");
  }
  document.querySelectorAll("[data-palette]").forEach(
    (b) =>
      (b.onclick = () => {
        palette = b.dataset.palette;
        change();
      }),
  );
  el("mode").onclick = () => {
    mode = mode === "light" ? "dark" : "light";
    change();
  };
  change();
  el("jump").onchange = () => {
    location.hash = el("jump").value;
  };
  const nav = [...document.querySelectorAll("nav a")];
  const track = () => {
    const current = nav.filter((a) => el(a.hash.slice(1)).getBoundingClientRect().top < 125).at(-1);
    nav.forEach((a) => a.classList.toggle("current", a === current));
    el("jump").value = current?.hash.slice(1) || "cover";
  };
  window.addEventListener("scroll", track, { passive: true });
  track();
}
export async function makeBook(page) {
  let count = 0;
  const section = (id, title, part, body, cls = "") => {
    count++;
    let n = String(count).padStart(2, "0");
    return `<section id="${id}" class="sheet ${cls}">${title ? `<div class="heading"><h2>${title}</h2><span>${part} &nbsp; / &nbsp; ${n}</span></div>` : ""}${body}<div class="stamp"><span>Orbit Zone &nbsp; / &nbsp; Brand guidelines</span><span>${n}</span></div></section>`;
  };
  const grid = (a, b, cls = "") => `<div class="grid ${cls}"><div>${a}</div><div>${b}</div></div>`;
  const fig = (src, caption, cls = "screen") =>
    `<figure>${img(src, caption, cls)}<figcaption>${caption}</figcaption></figure>`;
  const pic = {};
  for (let key of views) pic[key] = await preview(concepts + key, key === "today" ? 680 : 1750);
  for (let key of ["post", "portrait", "story", "share"])
    pic[key] = await preview("06-applications/social-media/" + key, 900);
  const app = img(tile, "App icon", "tile");
  const scene = `<div class="scene">${img(uri(svg(262, 362, '<g transform="translate(1 1)">' + mini + "</g>")), "Today, three of four tasks", "card")}${img(uri(svg(665, 845, '<g transform="translate(110 84)">' + book + "</g>")), "Orbit Zone journal", "journal")}${app}</div>`;
  let html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit Zone · Brand guidelines</title><link rel="icon" href="${tile}"><style>${fonts}${css()}body{--ink:${light.foreground};--paper:${light.background};--card:${light.card};--secondary:${light.secondary};--rule:${light.border};--primary:${light.primary};--sub:${light["muted-foreground"]};--grain:url(${grain})}</style></head><body><header><a aria-label="Orbit Zone home" href="#cover">${logo("horizontal")}</a><nav>${links}</nav><select aria-label="Chapters" id="jump"><option value="cover">Chapters</option>${dropdown}<option value="downloads">Assets</option></select><a class="pill" href="#downloads">Assets ${down}</a></header><main>`;
  html += section(
    "cover",
    "",
    "",
    `<div class="flex"><h1 class="ed">Brand guidelines</h1><span class="small">Second edition &nbsp; / &nbsp; 2026</span></div><div class="grid"><div class="lock">${logo("stacked")}<p>${desc}</p></div>${scene}</div><div class="foot"><span>A personal productivity workspace</span><a href="#strategy">Explore the guide &nbsp; ↓</a></div>`,
    "cover",
  );
  html += section(
    "strategy",
    "What we stand for",
    "Strategy",
    grid(
      `<p class="big">${voice[0][1]}</p><p>A goal can feel far away. A pencil, a free morning and a clock tower down the street put the first sketch within reach.</p><p>Orbit Zone gives that small action a place on the calendar and a place to look back on it.</p>`,
      dl(strategy, "compact"),
    ),
  );
  html += section(
    "principles",
    "A week in the sketchbook",
    "Strategy",
    grid(
      img(
        uri(read("04-graphic-language/illustrations/market.svg")),
        "Line drawing of the market square",
      ) +
        '<p class="note">One person wants to sketch twelve places in their city. Here’s how our values shape the experience of working on the eighth drawing.</p>',
      dl(values),
    ),
  );
  html += section(
    "logo",
    "The signature",
    "Logo",
    grid(
      `<div class="proportions">${logo("stacked")}</div><div class="variants">${logo("symbol")}${logo("wordmark")}${logo("horizontal")}</div>`,
      dl(logoRules.slice(0, 4)),
    ),
  );
  html += section(
    "scale",
    "From cover to favicon",
    "Logo",
    grid(
      `<div class="panel dark">${logo("horizontal", undefined, dark.foreground)}</div><div class="panel">${logo("horizontal", undefined, light.foreground)}</div>`,
      dl(logoRules.slice(4)) +
        `<div class="samples note">${[16, 32, 64, 112].map((n) => `<figure><img width="${n}" src="${uri(read("06-applications/app-icons/orbit-zone-" + (n === 112 ? 128 : n) + ".svg"))}" alt="Orbit Zone"><figcaption>${n} px</figcaption></figure>`).join("")}</div><p class="note">At 16, 32 and 48 px the symbol fills more of its tile. Use the supplied small artwork.</p>`,
    ),
  );
  html += section(
    "colours",
    "Signature colours",
    "Colour",
    `<div class="swatches">${Object.entries(signature)
      .map(
        ([k, c]) =>
          `<div><i style="background:${c}"></i><h3>${k}</h3><code>${c} &nbsp; RGB ${channels(c)}</code></div>`,
      )
      .join(
        "",
      )}</div><p class="note">Graphite is the master palette. The ring moves from foreground to muted ink through the primary colour. A radial highlight gives the sphere its depth.</p>`,
  );
  html += section(
    "themes",
    "Try a product theme",
    "Colour",
    `<div class="tools">${palettes.map((k) => `<button data-palette="${k}"><i style="background:${data[k + "-light"].colors.primary}"></i>${caps(k)}</button>`).join("")}<button id="mode">Dark mode</button></div>` +
      grid(
        `<div id="live" class="live"><img alt="Adaptive logo" id="live-logo" src="${data["graphite-light"].logo}"><aside><h3>Sketch 12 places in my city</h3><div class="meter"></div>8 of 12 sketches complete<br><span class="action">Add sketch</span></aside></div><div class="flex note"><strong id="caption" aria-live="polite"></strong><a class="web" id="get-theme" download>Save SVG ↓</a></div>`,
        '<div id="values"></div><p class="note">The logo draws its gradient stops from the selected primary and neutral colours. The chart and status colours stay separate.</p>',
      ),
  );
  html += section(
    "matrix",
    "Six palettes, two modes",
    "Colour",
    `<p>Graphite is the default. Each specimen pairs the horizontal mark with the background and primary colour for its mode.</p><div class="matrix">${Object.values(
      data,
    )
      .map(
        (t) =>
          `<figure style="background:${t.colors.background};color:${t.colors.foreground}">${img(t.logo, t.name)}${t.name} &nbsp; ${t.colors.primary}</figure>`,
      )
      .join("")}</div>`,
  );
  html += section(
    "type",
    "Type in use",
    "Typography",
    grid(
      `<div class="sample">Aa 8</div><h3>Poppins</h3><p>Headings, dates and figures. Use tabular numbers when a value can change.</p><br><p style="font-size:34px">Draw the market clock.</p><h3 class="note">Roboto Variable</h3><p>Body text, controls and everyday instructions.</p>`,
      `${[["Role", "Family", "px / line", "Detail"], ...type].map((r) => '<div class="row">' + r.map((v) => "<span>" + v + "</span>").join("") + "</div>").join("")}<p class="note">On phones use 32 / 38 for display and 16 px for form text. Keep prose left aligned. The wordmark has its own drawn letterforms.</p>`,
    ),
  );
  html += section(
    "graphics",
    "The orbital line",
    "Graphic language",
    grid(
      `<div style="position:relative">${img(uri(read("04-graphic-language/patterns/paths.svg")))}<div style="position:absolute;inset:22% 20%">${img(uri(read("04-graphic-language/illustrations/market.svg")), "Market clock inside a set of orbits")}</div></div>`,
      dl(imagery, "compact"),
    ),
  );
  html += section(
    "voice",
    "A useful next step",
    "Voice",
    grid(
      `<p class="big">“Choose another day for this task.”</p><p>After a missed day, offer a way back. Skip the lecture about a broken streak. Keep praise brief and give the person control over what happens next.</p><p>Use sentence case, plain verbs and the name Orbit Zone in prose. Keep the capital O and Z in the drawn wordmark.</p>`,
      dl(voice, "compact"),
    ),
  );
  html += section(
    "product",
    "Product foundations",
    "Product",
    `<div class="trio top">${[system.slice(0, 4), system.slice(4, 8), system.slice(8)].map((s) => dl(s)).join("")}</div><p class="small note">Use Hairline and shadcn components with the shared icon facade and semantic tokens from globals.css.</p>`,
  );
  html += section(
    "terms",
    "A shared vocabulary",
    "Product",
    grid(dl(glossary, "compact"), fig(pic.today, "Today on mobile · Violet dark", "phone")),
  );
  html += section(
    "applications",
    "From intention to action",
    "Applications",
    grid(
      fig(pic.landing, "Landing page · Graphite light"),
      fig(pic["sign-in"], "Sign in · Graphite dark"),
    ) +
      '<p class="note">Start with the promise and a specific example. On return visits, keep the invitation short. These screens use fictional data.</p>',
  );
  html += section(
    "workspace",
    "The personal workspace",
    "Applications",
    grid(
      fig(pic.dashboard, "Today · A separate count for the day’s tasks and the larger goal."),
      fig(pic.goals, "Edit goal · Set the finish line, cadence and next task."),
    ) +
      '<p class="note">A good dashboard answers two questions. What can I do now? How does it move my goal forward?</p>',
  );
  html += section(
    "materials",
    "A place to reflect",
    "Applications",
    grid(
      fig(pic.journal, "Journal · Terracotta light") +
        '<p class="note">Carry the same mark from the digital journal to an A5 cover. Leave the orbital symbol room to breathe on the dark linen.</p>',
      fig(await preview("06-applications/journal/mockup", 940), "A5 journal · 148 × 210 mm", ""),
    ),
  );
  html += section(
    "social",
    "Launch artwork",
    "Applications",
    `<div class="rowPics">${fig(pic.post, "Square · 1080 × 1080", "")}${fig(pic.portrait, "Portrait · 1080 × 1350", "")}${fig(pic.story, "Story · 1080 × 1920", "")}</div>`,
  );
  html += section(
    "campaign",
    "Sharing and recognition",
    "Applications",
    grid(
      fig(pic.share, "Link preview · 1200 × 630") + `<div class="tiles">${app + app + app}</div>`,
      dl([
        [
          "Campaign",
          "Give each post one job. Introduce an action, show a practice or invite reflection. Keep copy away from illustration edges.",
        ],
        [
          "App icon",
          "Pair the Graphite dark symbol with its dark tile. The export set spans 16 to 1024 px.",
        ],
        [
          "Artwork",
          "Use SVG for scaling and PNG for fixed-size placements. Keep the transparent master on plain surfaces.",
        ],
        [
          "Print",
          "The A5 cover is supplied at trim size. Confirm bleed, material and colour proofs with the printer before production.",
        ],
      ]),
    ),
  );
  html += section("motion", "Orbit in motion", "Motion", await gallery(page));
  html += section(
    "downloads",
    "Asset library",
    "Files",
    `<p>Save a file below or use the theme preview to export a coloured logo. The full folder includes the print edition and editable sources.</p><div class="downloads note">${files()}</div><div class="foot note"><a href="#cover">Back to top ↑</a><span>Orbit Zone &nbsp; / &nbsp; 2026</span></div>`,
  );
  html +=
    "</main><script>(" +
    wire.toString() +
    ")(" +
    JSON.stringify(data) +
    ");(" +
    player.toString() +
    ")(" +
    mount.toString() +
    ")</script></body></html>";
  save(
    "index.html",
    await format(html, { ...(await resolveConfig(root + "index.html")), parser: "html" }),
  );
  await page.setViewportSize({ width: 1123, height: 794 });
  await page.goto(pathToFileURL(root + "index.html").href);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready);
  console.log(
    "Print overflow",
    await page.evaluate(() =>
      Array.from(document.querySelectorAll(".sheet:not(#downloads)"))
        .map((el) => [
          el.id,
          Math.round(
            el.querySelector(".stamp").getBoundingClientRect().top -
              el.querySelector(".stamp").previousElementSibling.getBoundingClientRect().bottom,
          ),
        ])
        .filter((x) => x[1] < 0),
    ),
  );
  await page.pdf({
    path: root + pdf,
    preferCSSPageSize: true,
    printBackground: true,
    outline: true,
    tagged: true,
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let browser = await launch();
  try {
    let page = await browser.newPage({ viewport: { width: 1123, height: 794 } });
    if (!process.argv.includes("--book")) {
      await buildIdentity();
      writeDocs();
      for (const f of [
        "01-strategy/brand-strategy.md",
        "01-strategy/verbal-identity.md",
        "02-logos/usage.md",
        "03-foundations/brand-tokens.json",
        "03-foundations/colours.md",
        "03-foundations/typography.md",
        "04-graphic-language/iconography.md",
        "05-product-design/design-system.md",
      ]) {
        save(
          f,
          await format(read(f).toString(), {
            ...(await resolveConfig(root + f)),
            filepath: root + f,
          }),
        );
      }
      await artwork(page);
      await screens(page);
    }
    await page.setViewportSize({ width: 1123, height: 794 });
    await makeBook(page);
  } finally {
    await browser.close();
  }
}
