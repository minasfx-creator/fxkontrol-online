# Import integrity audit

Run `npm run audit:imports` to list unresolved literal relative and @/ imports across the TypeScript application, including type imports, re-exports and dynamic import literals. It uses the installed TypeScript compiler to resolve module paths, with a physical-file fallback for Vite resources. Existing unresolved references are reported without failing CI while the recovery is underway.

Run `npm run audit:imports:strict` to require zero unresolved local references, and `npm run test:repo-audit` to verify the audit itself. CI runs the fixture test and the report after npm ci.

Scope: static module paths in files included by tsconfig.app.json. Not a type check, dependency scanner, runtime validation or proof of full functionality. It does not resolve arbitrary computed imports, custom aliases other than @/, or plugin-generated virtual modules. Review findings before acting. Once the baseline is clean, adopt strict mode in CI.

Historical SkyCanvas V2 inventory: the tree of commit ce14e34964cfd5820df86282ccb2ea29506c1246 contains 17 files under src/components/show3d/v2, versus one in the audited current tree. Preserve the current entry and compare the dependency closure before restoring. No historical runtime code was restored in this change.
