# Agent workflow tools

These tools help contributors inspect and change the repository. They are not
application dependencies and do not run in development, tests, or deployment.

## MStack

The architecture work used `mholtzscher/skills@mstack` at commit
`b97d5a9a155bc72ebb982defb2a1f27e424fe9b3`. The skill was installed for the
Codex user and its orchestration, boundary, behavior-test, reader-load, and
verifiable-unit guidance informed the architecture guide and this repository's
implementation plan.

Install or refresh it in a contributor environment with:

```sh
npx skills add mholtzscher/skills@mstack -g -y
```

Review the installed skill before use. It can direct agents to write files and
delegate review inside the limits supplied by the current task.

## ECC

ECC `2.2.3` was configured through Codex's native plugin lifecycle from
`affaan-m/ECC`. It is a user-level development skill bundle. Codex owns hook
trust, and the Claude Code scope and hook-profile choices do not apply here.

Check the installed version with `codex plugin list --json`. Setup and removal
belong in the contributor's Codex configuration, not in `package.json` or the
application's scripts.
