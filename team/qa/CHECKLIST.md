# QA checklist: run after every lesson

All commands run from `~/mukul/llm-stealth/game`. Local only. Paste failures back to the tech lead with the first error line.

## 1. Environment sanity

| Command | Look at |
|---|---|
| `node -v` | v22 or newer once the Node move is done. On v20 a failing test hides its diff (vitest `Map.groupBy` crash): an "Unhandled Error ... Map.groupBy" means a test failed; read it with `npx vitest run --reporter=dot` or `--reporter=json`. |
| `find packages -path '*/node_modules' -prune -o -path '*/src/*' \( -name '*.js' -o -name '*.d.ts' \) -print -o -path '*/test/*' \( -name '*.js' -o -name '*.d.ts' \) -print` | Must print nothing. Any hit is a stale file that can shadow `.ts` (audit F1). |

## 2. Build and types

| Command | Look at |
|---|---|
| `pnpm typecheck` | Exit 0, no output. Run before `pnpm test` while client and gameplay-base tests read `packages/*/dist` (audit F2). |
| `pnpm build` | Exit 0. Run when the lesson touches client, render or apps/web. |

## 3. Tests

| Command | Look at |
|---|---|
| `pnpm test` | All pass. Compare counts with the last run (14 files, 273 tests on 2026-12-16): the number rises by about the lesson's new tests, never drops. A drop means a test was deleted, skipped or renamed. |
| `grep -rn -e ".only(" -e ".skip(" -e ".todo(" -e "xit(" -e "xdescribe(" packages/*/test` | Must print nothing. |
| `pnpm test -- --reporter=verbose` (if counts look off) | The lesson's new test names appear. |

## 4. Determinism

| Command | Look at |
|---|---|
| `pnpm sim -- --seed 1` | `hash=95abae818554ce40 (seed 1; seed 2 = 4307f4685fa8d9e9; old 85702291960afb58 retired by C02.H1)`, unless the lesson deliberately changed hashed state (the lesson note says so and the golden is updated). |
| `pnpm sim -- --seed 1` again, then `--seed 2` | Seed 1 identical both times; seed 2 differs. |
| `grep -rn -e "Math.random" -e "Date.now" -e "new Date" -e "performance.now" -e getRandomValues packages/*/src apps/*/src` | Only `packages/client/src/game.ts` (render clock) may appear. A hit in core, schema or gameplay-* is a defect. |
| `grep -rnE "\.sort\(\)" packages/*/src` | No comparator-less sort on ids, objects or locale strings. |

## 5. What the lesson added (read, do not only run)

- Each new public function or exported type has a test naming it, with a failing-input case next to the passing one.
- New data files (maps, levels, assets) are listed by `allDataFiles()` and pass `fixtures.test.ts`; the fixture list grew.
- New systems: in the plugin manifest `provides.systems`, namespaced id, `after` only within one phase, an order test added.
- New hashed state: included in `serializeState`, and a test shows it changes the hash.
- New randomness: drawn from a named `world.rng.stream("...")`, never the root stream (the root state is not hashed yet, audit F4).
- Test imports use `../src/*.ts` and `@llmstealth/*`; no `.js` specifier for a file that also exists as `.ts`.
- New migration step: appended to the kind's list, old-version fixture kept, input not mutated.
- Plugin changes: a failing install leaves no component, system or side effect behind.

## 6. Report back

Counts (files, tests), `typecheck` and `sim` results, the hash seen, any grep hit, any new export not named in a test, and one line on what was not checked.
