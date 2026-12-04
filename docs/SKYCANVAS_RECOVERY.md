# SkyCanvas V2 — selective recovery

Source: ce14e34964cfd5820df86282ccb2ea29506c1246. Six missing files restored as exact historical blobs in the original directory, without replacing the current entry or activating the viewport in the application.

| Component | Role |
| --- | --- |
| AdaptiveDPRController | Visual rendering resolution adaptation |
| Environment | Night sky and ground |
| PerfHUD | Rendering metrics |
| SkyCanvas2ErrorBoundary | React render error recovery |
| WebGLContextRecovery | WebGL context events |
| types | Shared visual interface declarations |

The recovered files reference React, React Three Fiber, Drei and Three.js, already declared in package.json; the types file has no imports. This is a static dependency review, not a successful build or GPU test. Historical implementation is preserved verbatim for review.

Remaining blockers: the current SkyCanvas2 imports absent LightPointsLayer, PyroPadsLayer, ExplosionsLayer, StageLayer and FixturesLayer. Current featureFlags.ts also does not export isSkycanvasV2StageEnabled; the feature flag contract needs reconciliation. Do not enable SkyCanvas2 or change the active editor until its complete dependency graph is verified. No hardware, firing, export, real-world equipment or safety code changed.

Acceptance gates: resolve remaining references; run TypeScript, test and production build; test WebGL context recovery in a browser; benchmark resolution adaptation and rendering metrics; compare visual presentation with the active editor; keep existing default route until approved. No performance improvements are claimed before measurement.
