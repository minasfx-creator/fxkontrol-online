# Architecture Rules

- SkyCanvas lighting consumers read the single per-frame burst snapshot; why: exposure, GI, flares, reflections, and probes must share exact break timing and position.
- Ascending pyro orientation resolves through `resolveLaunchAxis`; why: physics, trails, shells, and debug vectors must use one upward-safe world convention.