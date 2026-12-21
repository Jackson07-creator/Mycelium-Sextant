# Performance Guidelines

Maintain a stable animation loop by keeping per-frame work predictable.

- Reuse particle and beam objects where possible.
- Avoid unnecessary DOM updates inside the animation loop.
- Cap decorative particle counts.
- Scale visual effects down on smaller or slower devices.
- Pause or reduce animation work when the page is hidden.

Gameplay calculations should remain deterministic and independent of decorative effects.
