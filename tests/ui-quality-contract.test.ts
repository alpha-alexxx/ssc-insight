import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(join(root, path), "utf8");

function walk(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

test("shared visual contracts cover gradients, shadows, text, focus and route motion", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /--tone-25:\s*color-mix\(in oklch/);
  assert.match(css, /var\(--tone-25\) 6\.25%/);
  assert.match(css, /var\(--tone-75\) 93\.75%/);
  assert.match(css, /--shadow-tint:\s*var\(--foreground\)/);
  assert.match(css, /\.tonal-page,[\s\S]*--shadow-tint:\s*var\(--primary\)/);
  assert.match(css, /@utility focus-ring/);
  assert.match(css, /@utility text-highlight/);
  assert.match(css, /box-decoration-break:\s*clone/);
  assert.match(css, /font-variant-numeric:\s*slashed-zero/);
  assert.match(css, /::view-transition-old\(\.route-forward\)/);
  assert.match(css, /::view-transition-new\(\.route-back\)/);
  assert.match(css, /pointer-events:\s*none/);
});

test("action primitives keep labels single-line and expose compact phone wording", () => {
  const button = read("src/components/ui/button.tsx");
  const status = read("src/components/ui/status-button.tsx");
  assert.match(button, /compactLabel\?:/);
  assert.match(button, /whitespace-nowrap/);
  assert.match(button, /const FOCUS = "focus-ring"/);
  assert.match(status, /compactLabel\?:/);
  assert.match(status, /whitespace-nowrap/);
});

test("image viewer guides are accessible, non-scaling and aligned to the image plane", () => {
  const viewer = read("src/components/ui/image-viewer.tsx");
  assert.match(viewer, /showGuides\?: string/);
  assert.match(viewer, /hideGuides\?: string/);
  assert.match(viewer, /aria-pressed=\{guides\}/);
  assert.match(viewer, /event\.key\.toLowerCase\(\) === "g"/);
  assert.match(viewer, /vectorEffect="non-scaling-stroke"/);
  assert.match(viewer, /size-11 sm:size-10/);
  assert.match(viewer, /\{guides && i === view\.index && <AlignmentGuides \/>\}/);
});

test("public metadata includes a 1200x630 preview image and private routes stay out of previews", () => {
  const page = read("src/app/page.tsx");
  const layout = read("src/app/layout.tsx");
  const workspace = read("src/app/(workspace)/layout.tsx");
  const png = readFileSync(join(root, "public/orbit-zone/social-share.png"));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.match(layout, /metadataBase:\s*siteOrigin\(\)/);
  assert.match(page, /alternates:\s*\{\s*canonical:\s*"\/"/);
  assert.match(page, /openGraph:/);
  assert.match(page, /twitter:/);
  assert.match(page, /\/orbit-zone\/social-share\.png/);
  assert.match(workspace, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false/);
});

test("mobile shells use svh and shared overlays fade as isolated groups", () => {
  const workspace = read("src/features/workspace/client/app-shell.tsx");
  /**
   * Ask alone is a bounded workspace, not a naturally scrolling document.
   * Its composer must track the actual mobile viewport as browser chrome
   * retracts; every ordinary workspace keeps the original svh contract.
   */
  const ordinaryWorkspace = workspace.replaceAll(
    'view === "ask" && "h-dvh min-h-0 lg:h-dvh',
    'view === "ask" && "h-svh min-h-0 lg:h-svh',
  );
  assert.match(workspace, /min-h-svh/);
  assert.match(workspace, /lg:fixed lg:inset-0 lg:h-svh lg:overflow-clip/);
  assert.match(workspace, /view === "ask" && "h-dvh min-h-0 lg:h-dvh overflow-hidden"/);
  assert.doesNotMatch(ordinaryWorkspace, /\bdvh\b/);
  assert.match(read("src/components/ui/page-transition.tsx"), /ViewTransition/);
  assert.match(read("src/app/(workspace)/template.tsx"), /<PageTransition>/);
  assert.match(
    read("src/features/workspace/client/workspace-sidebar.tsx"),
    /transitionTypes=\{item\.view === "plans"/,
  );
  assert.match(read("src/components/ui/breadcrumb.tsx"), /transitionTypes=\{\[ROUTE_BACK\]\}/);
  assert.match(read("src/components/ui/dialog.tsx"), /fade-group/);
  assert.match(read("src/components/ui/sheet.tsx"), /fade-group/);
});

test("readable product copy does not use sub-12px inline sizes", () => {
  const allowed: string[] = [];
  const violations = walk(join(root, "src"))
    .filter((path) => /\.(tsx|css)$/.test(path))
    .map((path) => relative(root, path).replaceAll("\\", "/"))
    .filter((path) => !allowed.some((prefix) => path.startsWith(prefix)))
    .flatMap((path) => {
      const text = read(path);
      return [...text.matchAll(/text-\[(8|9|10(?:\.5)?|11(?:\.5)?)px\]/g)].map(
        (match) => `${path}: ${match[0]}`,
      );
    });
  assert.deepEqual(violations, []);
});

test("workspace shell exposes a skip-to-content link to the main landmark", () => {
  const shell = read("src/features/workspace/client/app-shell.tsx");
  // The link is the first focusable element of the framed surface and
  // targets the scrolling main landmark.
  assert.match(shell, /className="workspace-skip" href="#main-content"/);
  // The target must exist and be focusable so the browser moves focus.
  assert.match(shell, /id="main-content"/);
  assert.match(shell, /tabIndex=\{-1\}/);
  // The visually-hidden-until-focused pattern is styled on workspace tokens.
  const css = read("src/app/globals.css");
  assert.match(css, /\.workspace-skip\s*{[^}]*position:\s*fixed/s);
  assert.match(css, /\.workspace-skip:focus\s*{[^}]*transform:\s*translate\(-50%,\s*0\)/s);
});
