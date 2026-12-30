import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();
const facade = readFileSync(join(ROOT, "src/components/ui/icon.tsx"), "utf8");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "generated") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

test("the icon facade is Hugeicons-only with no Lucide or static render path", () => {
  assert.match(facade, /from "@animateicons\/react\/huge"/);
  assert.doesNotMatch(facade, /@animateicons\/react\/lucide/);
  assert.doesNotMatch(facade, /lucide-react/);
  assert.doesNotMatch(pkg.dependencies?.["lucide-react"] ?? "", /lucide/);
  assert.equal(pkg.dependencies?.["lucide-react"], undefined, "lucide-react is not a dependency");
});

test("formerly Lucide-backed meanings resolve to Huge animated icons", () => {
  for (const [name, icon] of [
    ["arrowUpRight", "ArrowUpRight01Icon"],
    ["arrowDownRight", "ArrowDownRight01Icon"],
    ["warning", "Alert02Icon"],
    ["success", "CheckmarkCircle01Icon"],
    ["plus", "Add01Icon"],
    ["folder", "Folder01Icon"],
    ["list", "LeftToRightListBulletIcon"],
    ["listChecks", "CheckListIcon"],
    ["listOrdered", "LeftToRightListNumberIcon"],
    ["warning", "Alert02Icon"],
    ["cloud", "ServerIcon"],
    ["pin", "StarIcon"],
    ["pinOff", "StarOffIcon"],
    ["help", "HelpCircleIcon"],
    ["chart", "Analytics01Icon"],
    ["report", "Analytics01Icon"],
    ["trend", "AnalyticsUpIcon"],
    ["compare", "ArrowLeftRightIcon"],
    ["link", "Link01Icon"],
    ["chat", "Chat01Icon"],
    ["notebookPen", "Notebook01Icon"],
    ["quote", "QuoteIcon"],
    ["archive", "DeliveryBox01Icon"],
    ["alert", "AlertCircleIcon"],
    ["system", "BrowserIcon"],
    ["google", "GoogleIcon"],
  ] as const) {
    assert.match(facade, new RegExp(`${name}: toIcon\\(${icon}\\)`), `${name} resolves to ${icon}`);
  }
});

test("no source file imports lucide-react directly", () => {
  const offenders = sourceFiles(join(ROOT, "src"))
    .filter((file) => /from ["']lucide-react["']/.test(readFileSync(file, "utf8")))
    .map((file) => file.slice(ROOT.length + 1));
  assert.deepEqual(offenders, []);
});
