# Quality baseline — private FXKONTROL candidate

Base snapshot: 2feeb53ce7c60a7adc18d96b031f7cdca0201e31, branch lovABLE. 127 files matching test/spec extensions in the tree, not a verified test pass count.

## Reused infrastructure
The local import audit and fixture test were ported from the public organization work, commit 2f0059dd36a682337b071d3f83e7676e00d64a35. No application code was copied. The private base uses the same TypeScript alias configuration. Its unresolved-import baseline must be independently measured.

## Reproducibility blocker
Static comparison found 15 dependency declaration differences between package.json and package-lock.json root metadata, plus stale project name/version metadata. The lockfile still identifies a starter project. The new independent audit reports mismatches even if npm ci fails. It is not a complete dependency graph verifier. Do not copy the other repository's lockfile: dependencies differ. Regenerate using an authorized package registry and verify npm ci. No manifest dependency versions changed.

## Validation
The new workflow targets the organization branch and PRs against lovABLE. It runs a separate no-install lockfile audit, plus a clean install, import audit, tests and build. No external monitoring configuration changed, no deployment, no runtime integration, no secrets added. CI results pending.

## Branch review
The current Claude review branch has 2 exclusive commits and 8 changed files; the older Studio branch has 17 exclusive commits and 37 changed files. Review individually; no wholesale merges. Physical equipment operation and safety contracts are outside this organization change. Existing architecture rules in AGENTS.md are preserved.

## Next
Establish the private base's own clean installation and test baseline. Confirm active Lovable connection before selecting a definitive source of truth. Review rendering and UX components independently; do not replace them based on file count.

## Post-merge verification

Base lovABLE at d4a9fb882d250e85fe6f6b417c862b8ede3e4fb9: direct metadata comparison found zero differences across name, version, dependency, devDependency, optionalDependency and peerDependency declarations; lockfile contains 1538 entries. The earlier CI failed at npm ci because its dependency graph was out of sync. Do not treat metadata equality as proof of a clean install. New workflow runs on lovABLE pushes and chore branches, and makes metadata divergence a failing independent check. The earlier report-only import audit stays report-only until a private baseline is measured.

A narrowly scoped visual change guards night-sky inputs against non-finite numbers before passing color values to the rendering pipeline. Valid inputs and the existing artistic preset remain unchanged; two regression tests added. No changes to project geometry, effects programming, physical control, export, or hardware. Browser/GPU verification and full CI still required.
