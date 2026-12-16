# LLM Stealth

Original top-down stealth game prototype with an LLM director for NPCs. Read `DESIGN.md` first: it holds every decision so far, the layer plan and the entity model.

- Build layer by layer (see the Layers table in `DESIGN.md`); each layer only listens to and emits events on the bus.
- `prototype/index.html` is layer 0. Keep it working as the control version when adding layers.
- Record new technical decisions in the `software-learnings` skill (`references/13-game-npc-llm.md`) and product or design decisions in `DESIGN.md`.
- Keep the game original: no names, looks, levels or assets from existing games.
