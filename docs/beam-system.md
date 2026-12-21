# Beam System

The beam is the central visual explanation of the puzzle state.

## Expected behavior
- Start from a clearly marked emitter.
- Reflect from mirror surfaces according to their current angle.
- Stop or change state when blocked by solid geometry.
- Detect target intersections consistently.
- Recalculate after any mirror movement.

Visual beam rendering and puzzle collision logic should share the same geometry wherever practical, preventing a mismatch between what players see and what the game detects.
