# Game State

Keep the state required to render and validate a puzzle explicit.

Typical state includes:
- Current level identifier.
- Mirror angles.
- Target activation states.
- Selected mirror.
- Current mission step.
- Completion status.
- Audio preference.

Reset and level-transition operations should initialize all relevant state together to avoid carrying stale puzzle values into a new expedition.
