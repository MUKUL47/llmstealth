# Critic round 2: shared brief

Six specialist critics run in parallel. Each owns one area and writes one file: team/critique/round2-<area>.md.

## Bar: stricter than round 1
- Round 1 (team/critique/round1.md) was "Not fun yet: tidy systems demo, not a stealth game". The team claims 31 of 34 findings fixed. **Verify every round-1 finding in your area yourself**, in the real build: fixed, half-fixed, not fixed, or fixed but created a new problem. Give no credit for a fix that only works in a test.
- Be blunter than round 1. Judge against the best games in your area (for example Mark of the Ninja, Thief, Invisible Inc, Monaco, Hitman, Hotline Miami for top-down readability, Celeste for onboarding). Name what they do better, concretely. Never copy their names, art, levels or assets: the game must stay original.
- Every finding needs evidence: a screenshot path, an event log line, a number, or exact repro steps. No vague taste notes.
- Leave nothing out: bugs, feel, missing features, additions, texture, colour, effects, simulation, guardrails.
- Known, already being fixed (do not count): a guard can pop in on first sighting; heard-footstep pulses may not show.

## What to run
- Project: /home/mukul/mukul/llm-stealth. Game in game/ (pnpm workspace). Node 22: `source ~/.nvm/nvm.sh && nvm use 22`.
- Build: `cd game && pnpm build`. The demo is game/apps/web/dist/demo.html. Serve dist on 127.0.0.1 with your OWN port (given in your prompt). Levels: `?level=harbour-4` (Prologue), `c1-l1` (Open Plan), `c1-l2` (Dead Hours), `harbour-4b` (Prologue B, a proposal), `shapes-demo`. `?seed=N` pins a seed, `?showall` shows all guards.
- Browser: playwright-core at /home/mukul/mukul/wortweise/node_modules/playwright-core (import index.mjs), Chromium at /home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome. Drive it with real keys: WASD, Alt sneak, C crouch, Shift run, E use/hold, F coin, Tab, Esc, Backspace rewind.
- Bots and soak: packages/bots, `pnpm soak`, game/tools/maps/c1-soak.mjs, trace-bot.mjs. Shell previews: game/packages/shell/preview.html?screen=briefing|document|debrief|caught&level=... . Art mock: packs/art/feel/index.html. Story prototype: packs/ui/story/index.html.
- Design truth: DESIGN.md, team/critique/round1.md, packs/art/STYLE.md, content/story/*, content/design/*.json, content/audio/sounds.json.
- Scratch files go in /tmp/claude-1000/s/849064033906/scratchpad/ with your area as a filename prefix. Screenshots go to team/critique/shots/r2-<area>-*.png.

## Rules
- Do NOT edit game code, content, maps or art. You only write your round2 file, your screenshots and scratch files.
- No git, no remote commands, no installs, no deletes under ~/mukul. Stop your own server by its pid.
- Big changes (core mechanics, new features, direction) go in an "Owner questions" list as yes/no questions with your recommendation. Everything else is a team fix.

## Output format (round2-<area>.md)
1. Verdict: 3 lines max, blunt. Then a score of 1 to 10 for your area against the genre's best, with one line on why.
2. Round-1 check: one table (finding, status: fixed / half / not / regressed, evidence).
3. New findings: one table with columns id (prefix given in your prompt), area, finding, evidence, fix proposal, severity (blocker / high / medium / low), size (S / M / L), class (fix / addition / owner).
4. Owner questions: numbered yes/no, each with your recommendation.
5. Top 5: the five changes that would move your score most, in order.
