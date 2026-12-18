# Integration fixer 1 (2026-12-18)

Follows team/handoff/speed-set-b-retune.md §8.

## 1. `pnpm typecheck`: clean

- **Cause.** The new test `game/packages/headless/test/post-tiles.test.ts` (created 2026-12-18 10:09) imported `../../content-base/src/index.ts` by relative path. That pulled content-base's source, with its `import ... with { type: "json" }` lines, into the `tsconfig.test.json` program. That program inherits `module: ES2022` from tsconfig.base.json, which has no import attributes, so it raised 50 TS2823 errors. content-base's own tsconfig (`module: ESNext`) was never the issue; no TS version or tsconfig changed.
- **Fix.** One line: the test imports `assetFiles` from `@llmstealth/content-base`, as `content.test.ts` already does. Vitest aliases that to the source (vitest.config.ts) and tsc reads the built `.d.ts`, so vite, vitest and the headless runs are unchanged.
- **Checks.** The full `pnpm typecheck` passes, and `post-tiles.test.ts` passes 4/4.
- **Not mine.** The first run also showed an `apps/web/src/iso/iso-renderer.ts(596)` `THREE.Euler` error. It was gone on the next run: an iso/ agent fixed it while I worked, and I did not touch iso/.

## 2. Forge scene rebuild and lamp range

- **Scenes.**
  - Before my lamp change, re-running `tools/map-to-scene.mjs` on the current c1-l3 and c1-l2 maps matched the checked-in scenes except for the source hashes.
  - Teague's new late loop is schedule data (shift `r-teague-late`), which the converter does not read; scenes show the map routes.
  - Pike's (16,16) start was already in `scenes/c1-l2-full.json` from the 10:27 run.
  - The prologue (harbour-4b) has no forge scene and the game maps no set to it (`forge-map.json` sets: c1-l3 only), so there was nothing to rebuild there.
- **Lamp range from the sim radius.**
  - Changed `forge/tools/map-to-scene.mjs` and `scenes/mapping/map-mapping.json` (`lamps.rangeFrom: "simRadius"`).
  - `range` = hypot(sim radius in tiles, 2.4 m), with intensity × win(h, oldRange) / win(h, range). This is exactly `ForgeSet.fitLight`, so fitLight is now a no-op on these sets and can be removed from `apps/web/src/iso/set-scene.ts` and `iso-renderer.ts:1231`. I left it in place because iso/ is owned by other agents.
  - c1-l3 lamps are now 2.7-4.0 m, with intensity up to about 6x on 1.2-tile radii.
- **Rebuilt and published.**
  - Regenerated `records-vault-full` and `c1-l2-full`, then ran `node engine/scene-cli.mjs records-vault-full c1-l2-full` (scene glb and set glb).
  - Ran `npm run lock` (219 files), `lock:check` (OK) and `validate:gltf` (118 files, 0 issues).
  - Ran `tools/export-hub-scenes.mjs`, which overwrites only (3 scenes), then `node game/tools/forge-sync.mjs`. The c1-l3 set is byte-identical in `public/forge`.
- **Tests.**
  - Full forge `npm test`: 921 pass, 0 fail, 1 skipped.
  - Game `apps/web/test` light-mask, set-scene and anim-driver: 23/23.
  - One test changed: `forge/validate/lightmask.test.mjs`. Its "dark behind the lift" points now lie past the desk lamp's 4.0 m range. There the lamp gives no light and the texel belongs to another lamp on the same channel, so the test accepts out-of-range or dark. The lit-side checks and the polygon checks are unchanged.
- **Docs.** Updated forge README (map converter, lamps) and DECISIONS.md (2026-12-18 entry).
- **Still open.** The migration scribe should record the lamp range rule.

## 3. Remaining full-test failures from slice 2

- **render-canvas2d lightmap "no light polygon on harbour-4 crosses a blocking segment": fixed, test-only.** The test made one vitest `expect` call per polygon vertex for each segment, which took 3.4 s alone against the 5 s timeout. It now collects failures in plain JS and asserts once. The check is the same, and the test runs in 44 ms.
- **c1-l3 route-loud (route test and route-slack): left red.** It waits on the owner's design call, options (a), (b) or (c) in speed-set-b-retune.md §8.2.
- **Still there:** `packages/headless/test/zz-clockdbg.test.ts`, a scratch debug test. Not deleted, by rule.

## Files changed

- game/packages/headless/test/post-tiles.test.ts (import line)
- game/packages/render-canvas2d/test/lightmap.test.ts (first test's loop)
- forge/tools/map-to-scene.mjs, forge/scenes/mapping/map-mapping.json
- forge/scenes/records-vault-full.json, forge/scenes/c1-l2-full.json, forge/scenes/mapping/*.report.json (regenerated)
- forge/out/scenes/* and forge/forge.lock.json (rebuilt and locked), forge/validate/lightmask.test.mjs, forge/README.md, forge/DECISIONS.md
- hub/live/forge/out/scenes/* and viewer files (hub export), game/apps/web/public/forge/* (forge-sync)
