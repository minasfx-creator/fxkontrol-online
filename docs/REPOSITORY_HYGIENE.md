# Repository hygiene and distribution migration

This change prevents new tracked environment files, dependency/build directories and distribution files, while retaining exact-path exceptions for nine existing legacy files. It does not read or print their contents. A filename-based check is not a secret scanner, does not inspect the history and does not detect modifications to grandfathered paths or credentials in arbitrary files. Review existing environment values privately and rotate any exposed secrets. Public client configuration and private credentials must be distinguished before removal. Do not copy real values into templates.

## Distribution migration
- Current tracked release files total 98,608,079 logical bytes; retain installer source scripts and instructions.
- Two tracked app.asar files each occupy 37,253,968 bytes. Do not assume they are interchangeable without verifying checksums and installer dependencies.
- Build and verify Windows installer/portable outputs in an authorized environment, then migrate to a designated release channel.
- Remove generated outputs and legacy path exceptions in a separate reviewed change after validating distribution; ordinary Git removal will not shrink existing history.
- Do not rewrite history, alter repository visibility or publish a new release without explicit authorization.

## Commands
- npm run audit:tracked — checks Git index paths, exits nonzero for new violations.
- npm run test:repo-audit — includes fixture tests.
- CI runs the guard after clean install. It does not claim existing tracked environment files are safe.
