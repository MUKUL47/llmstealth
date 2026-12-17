# Inbox: qa

## Open
- [2026-12-17] bots only play card -> file -> east exit; teach them the routes in game/tools/maps/harbour-full.design.json (quiet, clever, loud, escapes). Captain shows 0 sight every run: check it moves.
- [2026-12-16] from tech: headless Chromium reports a phantom drifting gamepad; screenshot scripts should stub navigator.getGamepads.
- [2026-12-16] play golden re-pinned to c59ba60aef08d111 (guards + vision in the play profile); `pnpm sim --profile play` prints event counts.
- [2026-12-16] from integrator: play golden cbf371e82bd1f249 (seed 1, will be re-pinned when guards join); `pnpm sim --profile play` runs the harbour-4 walkthrough.
- [2026-12-16] from design: the 8 examples + sequence in content/design/detection.json (expect) are core-mechanic test cases for C09.
- [2026-12-16] owner: tests cover core mechanics only; fun/feel/look are judged in demos, not tested. Prune boilerplate where it adds nothing; bring a real map with moving characters into the determinism golden once guards act (C09+).
- [2026-12-16] from art: add `node packs/art/tools/build.js` to the checklist; it fails on icon body/tag/box mismatches and broken look-token references.
- [2026-12-16] from tech: schema validateEntities does not check entityRef targets exist; only spawnMap does. Candidate for editor validation (C15).
- [2026-12-16] from tech: movers not in the default profile yet; add a collision soak (bot random walks on test-map.json) once the player action exists in C06.
- [2026-12-16] from tech: bootContent has 3 tests; add a visual check of demo.html?profile=minimal to the demo-checkpoint routine.
- [2026-12-16] from tech: now 21 files / 331 tests; content-base assets live in packages/content-base/src/assets/ (covered by assets-folder.test.ts, not allDataFiles()); new command `pnpm catalog` for the checklist.
- [2026-12-16] from tech: CHECKLIST can drop the "root rng not hashed" caveat; banned-API and stale-file checks are now enforced by packages/headless/test/hygiene.test.ts. Golden hash updated in CHECKLIST by the orchestrator.

## Done
