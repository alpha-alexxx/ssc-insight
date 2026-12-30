import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

const SCRIPT = fileURLToPath(new URL("../scripts/check-px-baseline.mjs", import.meta.url));

function runGate(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: "utf8",
  });
}

test("px gate matches local declarations when unrelated classes change on the line", () => {
  const root = mkdtempSync(join(tmpdir(), "px-gate-"));
  try {
    mkdirSync(join(root, "src"), { recursive: true });
    const file = join(root, "src", "example.tsx");
    writeFileSync(file, 'const a = className="text-[13px] rounded-[10px]";\n');

    const update = runGate(root, "--update");
    assert.equal(update.status, 0, `${update.stdout}\n${update.stderr}`);
    const baseline = JSON.parse(readFileSync(join(root, ".stylelint-px-baseline.json"), "utf8"));
    assert.deepEqual(baseline["src/example.tsx"], {
      "rounded-[10px]": 1,
      "text-[13px]": 1,
    });

    // A token radius replacement on the same line must keep the existing px baselined.
    writeFileSync(file, 'const a = className="text-[13px] rounded-[var(--radius-card)]";\n');
    const pass = runGate(root);
    assert.equal(pass.status, 0, `${pass.stdout}\n${pass.stderr}`);

    // Adding another copy (even on the same line) is a new px hit and fails.
    writeFileSync(
      file,
      'const a = className="text-[13px] text-[13px] rounded-[var(--radius-card)]";\n',
    );
    const duplicate = runGate(root);
    assert.equal(duplicate.status, 1, `${duplicate.stdout}\n${duplicate.stderr}`);
    assert.match(duplicate.stderr, /src\/example\.tsx:1\s+text-\[13px\]/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
