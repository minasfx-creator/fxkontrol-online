# Architecture Rules

- SkyCanvas lighting consumers read the single per-frame burst snapshot; why: exposure, GI, flares, reflections, and probes must share exact break timing and position.
- Ascending pyro orientation resolves through `resolveLaunchAxis`; why: physics, trails, shells, and debug vectors must use one upward-safe world convention.
- Burst Lab calibration is passed as instance-local renderer props; why: A/B presets must never mutate operational render settings or global flags.
- Comet presentation uses simulation time for head, wake, tail and light; why: pause, replay and A/B captures must not depend on wall-clock time or viewport frame rate.
- Scene explosion lights derive directly from the current burst snapshot, not autonomous decay timers; why: scrubbing and pausing must not leave stale illumination.
- 3D finish values (night sky, bloom curve, highlight handling, tone-map exposure) and per-device quality budgets live in `src/render/finish/sceneFinish.ts`, read at runtime via `getRenderQuality()`; why: phones and desktops must share one tested source instead of scattered `innerWidth < 768` checks.
