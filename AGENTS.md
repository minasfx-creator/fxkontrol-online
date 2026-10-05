# Architecture Rules

- SkyCanvas lighting consumers read the single per-frame burst snapshot; why: exposure, GI, flares, reflections, and probes must share exact break timing and position.
- Ascending pyro orientation resolves through `resolveLaunchAxis`; why: physics, trails, shells, and debug vectors must use one upward-safe world convention.
- Burst Lab calibration is passed as instance-local renderer props; why: A/B presets must never mutate operational render settings or global flags.