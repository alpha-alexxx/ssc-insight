import { read, uri } from "./identity.mjs";

// Times select a representative still from each original timeline, in seconds.
export const clips = [
  ["Animated Orbit Zone", "animated-orbit-zone.svg", 2],
  ["Icon sketch", "orbit zone - sketch animation.svg", 3.4],
  ["Icon and text sketch", "orbit zone icon + text sketch.svg", 6.6],
  ["Icon to wordmark", "orbit zone Icon morph into texts.svg", 9],
  ["Loading", "loading-orbit.svg", 1.4],
  ["Success", "success-orbit.svg", 5],
  ["Error", "error-orbit.svg", 5],
];

// Used in both the offline viewer and the still renderer. Isolate the source
// styles and fragment IDs so they cannot recolour other artwork in the book.
export function mount(host, source) {
  const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
  const doc = new DOMParser().parseFromString(source, "image/svg+xml");
  const svg = document.importNode(doc.documentElement, true);
  // In a shadow tree the outer SVG is no longer the document root.
  for (const style of svg.querySelectorAll("style")) {
    style.textContent = style.textContent.replaceAll(":root", "svg");
  }
  svg.style.cssText = "display:block;width:100%;height:100%";
  shadow.replaceChildren(svg);
  return svg;
}

export async function gallery(page) {
  const rows = [];
  await page.goto("about:blank");
  await page.setContent(
    '<body style="margin:0"><div id="stage" style="height:100vh"></div></body>',
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const [title, file, time] of clips) {
    const raw = read("02-logos/motion/" + file);
    const source = raw.toString();
    const [width, height] = source
      .match(/viewBox="0 0 ([0-9]+) ([0-9]+)"/)
      .slice(1)
      .map(Number);
    await page.setViewportSize({ width: width * 2, height: height * 2 });
    await page.locator("#stage").evaluate(mount, source);
    await page.locator("#stage").evaluate((host, time) => {
      const svg = host.shadowRoot.firstElementChild;
      svg.pauseAnimations();
      svg.setCurrentTime(time);
      for (const a of svg.getAnimations({ subtree: true })) {
        a.pause();
        a.currentTime = time * 1000;
      }
    }, time);
    const poster = uri(await page.screenshot({ omitBackground: true }), "image/png");
    rows.push(
      `<div class="clip"><button aria-pressed="${!rows.length}" data-clip><img alt="" src="${poster}"><span>${title}</span></button><a aria-label="Download ${title} SVG" download="${file}" href="${uri(raw)}">SVG ↓</a></div>`,
    );
  }
  return `<div class="grid motion-layout"><div><div id="stage" role="img" aria-label="Animation preview"></div>
  <div class="tools playback"><button id="play" class="pill">Play</button><button id="restart">Restart</button><span id="clip-title" aria-live="polite"></span></div>
  <p class="note">These seven originals keep their own colours and lettering. <span class="web">Choose a still to preview it, then press Play.</span> Each SVG download includes the original animation.</p></div>
  <div class="clips">${rows.join("")}</div></div>`;
}

export function player(mount) {
  const stage = document.getElementById("stage");
  const play = document.getElementById("play");
  const choices = [...document.querySelectorAll("[data-clip]")];
  let selected, svg;
  function select(button) {
    selected = button;
    svg = null;

    const poster = button.querySelector("img").cloneNode();
    (stage.shadowRoot || stage.attachShadow({ mode: "open" })).replaceChildren(poster);
    poster.style.cssText = "width:100%;height:100%;object-fit:contain";
    play.textContent = "Play";
    stage.setAttribute("aria-label", button.textContent.trim() + " preview");
    document.getElementById("clip-title").textContent = button.textContent.trim();
    for (const b of choices) b.setAttribute("aria-pressed", String(b === button));
  }
  function start() {
    const encoded = selected.nextElementSibling.href.split(",")[1];
    const source = new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
    // Only an explicit Play or Restart opts into motion in this preview.
    svg = mount(stage, source.replaceAll("(prefers-reduced-motion: reduce)", "(max-width: 0px)"));
    svg.setCurrentTime(0);
    play.textContent = "Pause";
    // The horizontal sketch finishes once. The other six clips loop.
    const once = svg.querySelector('animate[dur="6.8s"]');
    if (once)
      once.addEventListener(
        "endEvent",
        () => {
          if (stage.shadowRoot.contains(once)) play.textContent = "Replay";
        },
        { once: true },
      );
  }
  play.onclick = () => {
    if (!svg || play.textContent === "Replay") return start();
    const resume = svg.animationsPaused();
    if (resume) svg.unpauseAnimations();
    else svg.pauseAnimations();
    for (const a of svg.getAnimations({ subtree: true })) {
      if (resume) a.play();
      else a.pause();
    }
    play.textContent = resume ? "Pause" : "Resume";
  };
  document.getElementById("restart").onclick = start;
  for (const b of choices) b.onclick = () => select(b);
  select(choices[0]);
  window.addEventListener("beforeprint", () => select(choices[0]));
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => select(selected));
}
