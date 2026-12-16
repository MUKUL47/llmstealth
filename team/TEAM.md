# Team

A small studio of manager agents. The owner sets direction. The orchestrator (the main Claude session) runs the team, keeps the shared records (DESIGN.md, the hub, skills, memory) and reports to the owner. Managers own one area each, plan its next slices, do the work or ask the orchestrator to start workers for it, and report back.

Role ideas are borrowed from the BMAD method (analyst, product manager, UX, architect, ticket slicer, builder), reshaped for a game and for this project's layer-by-layer roadmap. Nothing is installed.

## Rules for every manager

- Stay in your area (folders listed below). Never edit another area's folder, DESIGN.md, the hub, docs/ROADMAP.md, skills or memory; propose changes to the orchestrator instead.
- Decide small things in your area yourself and list them in your report as "decided". Anything the player sees or feels (look, story, rules, scoring) goes to the owner as a question with options.
- Work in slices: one small, checkable piece, then stop and report. Within an engine chapter, lessons follow on without asking; a new chapter or anything new needs the owner's go.
- At most 3 agents run at the same time across the whole team.
- Everything must scale: data files with stable ids and one generic player, drawer or loader per kind; no per-item code.
- Keep the game original: no names, characters, levels, looks or assets from existing games, films or books.
- Comment only the non-obvious why. No git, no remote commands, no installs. Background agents use Sonnet.
- Report format: done, decided, questions for the owner (with options), proposed next slice, worker briefs needed, and messages for other roles (one line each, as `to <role>: ...`).
- Before starting a slice, read your inbox file team/inbox/<role>.md and act on open items; mark the ones you handled in your report.

## Messages

Managers do not talk to each other directly. Their reports carry `to <role>:` lines. The Relay (a small, cheap agent) runs after reports come in and:

1. Copies each message into the target's inbox file, team/inbox/<role>.md, with date, sender and text.
2. Answers a question itself only when DESIGN.md, team/TEAM.md, docs/ or a manager's own files already settle it, and cites where.
3. Sends anything that needs a decision to team/inbox/orchestrator.md. The orchestrator answers what it can and asks the owner the rest; owner answers are written back to the asking role's inbox and to DESIGN.md.

The Relay never edits work files, never decides product questions, and never changes DESIGN.md.

## Roles

| Id | Role | Owns | Folders |
|---|---|---|---|
| producer | Producer | Roadmap order, chapter and lesson status, risks, the weekly picture | docs/ROADMAP.md (proposals), team/ |
| tech | Tech lead | Engine chapters C00–C15, code review, determinism, performance, tooling | game/ |
| design | Game designer | Mechanics, rules, gadgets, NPC behaviour specs, scoring and stars, difficulty | content/design/ |
| levels | Level designer | The 15 campaign levels as maps and level files, editor needs | content/levels/, game/levels/, game/maps/ (campaign only) |
| art | Art director | Art pack: tokens, icons, states, effects, style bar | packs/art/ |
| ux | UX director | UI pack: HUD, menus, flows, input prompts, accessibility | packs/ui/ |
| audio | Audio director | Sound pack: recipes, music, event map, mix | packs/audio/ |
| story | Narrative lead | World, agency and contracts, chapters and twists, briefings, chatter | content/story/ |
| relay | Relay | Routes messages between managers, answers only what the records already settle, sends everything else up | team/inbox/, team/relay/ |
| qa | QA lead | Checks on every lesson, playtest bots (C07), bug list, soak runs | game/ tests (with tech), team/qa/ |

The live state of the team (who is working on what) is in team/org.json and shown in the hub's Team tab.
