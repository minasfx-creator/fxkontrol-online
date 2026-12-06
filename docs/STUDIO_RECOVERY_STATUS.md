# Studio recovery status — 2026-12-05 (BRT)

## Open work
All six PRs were open and unmerged at inspection. Their original head CI workflows succeeded; Datadog synthetic workflows failed. These are not browser acceptance results.

| PR | Scope | Verified head |
|---|---|---|
| #105 | Floating panel interaction | 7732e13 |
| #106 | Script workspace display preferences | 5f7fd4f |
| #107 | Effect catalog search, favorites, recent selections | 5b51d84 |
| #108 | Optional editor work lighting | 7b68ceb |
| #109 | Missing position reference warning and selection cleanup | bbf69d0 |
| #110 | Expandable timeline workspace | 07e460a |

PR #110 additionally received presentation-only ruler and zoom-control styling at fb2f4b8; new CI is required.

#109 does not resolve orphaned simulation effects. Do not treat its warning as a validated repair or automatically delete associated project records.

## SwarmGPT visibility
The source tree contains SwarmGPT 2.0/3.0 module entry points and agent/pipeline files. The inspected PanelTabBar and Index desktop shell have no SwarmGPT entry. The existing scripts/local-import-baseline.json records 14 unresolved SwarmGPT references, including validation, compiler, core and advanced dependencies. See docs/CI_BASELINE.md. This is a recorded baseline, not a fresh exhaustive import scan.

Keep the incomplete module inactive. Before any integration, establish provenance, reconcile the dependency inventory, verify the isolated visual-only interface and obtain a separate review of the operational boundary. Do not expose an apparently functional generation or execution control until verified.

## Acceptance
- Verify timeline resizing and restoration in a desktop browser.
- Check audio loading and playback regression in a disconnected visual test project.
- Verify imported model contrast with editing lights off and on.
- Confirm all reported unresolved references with a fresh audit.
- Review PR conflicts and rerun CI against the integration candidate before release.
- Investigate Datadog failure separately; do not disable monitoring or commit credentials.

No deployment or production database changes performed.
