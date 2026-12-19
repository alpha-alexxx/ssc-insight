#!/usr/bin/env node

import { spawnSync } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const suites = ["test:node", "test:unit"];
let failed = false;

// A failure in the existing Node suite must not hide the result of the newer
// feature tests. Each suite reports with its own runner and exit status.
for (const suite of suites) {
  const result = spawnSync(npm, ["run", suite], { stdio: "inherit" });
  if (result.status !== 0) failed = true;
}

process.exitCode = failed ? 1 : 0;
