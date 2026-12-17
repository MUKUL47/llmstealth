// Tokens are the packs/ui draft tokens plus art tokens for the plan backdrop, scoped so the shell never leaks into the game page.
export const CSS = `
.gl-shell {
  --c-bg-0: #0a0d13; --c-bg-1: #11161f; --c-bg-2: #19202c; --c-line: #2c364a; --c-scrim: rgba(6, 8, 12, .78);
  --c-text: #e8ecf3; --c-text-dim: #a1adc2; --c-text-on-accent: #07141a;
  --c-accent: #6cc3e0; --c-ok: #62d6a4; --c-warn: #eab14c; --c-alert: #ff6b7d; --c-star: #f3c653;
  --c-floor: #141922; --c-floor-grid: #1a202b; --c-wall: #586681; --c-cone: #e0a24a; --c-player: #6fcf7a;
  --font-ui: "Inter", "Segoe UI", system-ui, -apple-system, "DejaVu Sans", sans-serif;
  --font-mono: ui-monospace, "DejaVu Sans Mono", Consolas, monospace;
  --txt: 1;
  --fs-sm: calc(14px * var(--txt)); --fs-md: calc(16px * var(--txt)); --fs-lg: calc(20px * var(--txt));
  --fs-xl: calc(32px * var(--txt)); --fs-display: calc(52px * var(--txt));
  --fw-bold: 650; --ls-caps: .08em;
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px; --sp-6: 40px;
  --r-sm: 6px; --r-md: 10px; --r-lg: 16px; --r-round: 999px; --bw: 1px; --hit: 44px;
  --glow-focus: 0 0 0 3px rgba(108, 195, 224, .45); --focus-ring: 2px solid var(--c-accent);
  --t-fast: 120ms; --t-med: 220ms;
  position: fixed; inset: 0; z-index: 1000; color: var(--c-text);
  font: 400 var(--fs-md)/1.4 var(--font-ui); -webkit-font-smoothing: antialiased;
}
.gl-shell[hidden] { display: none; }
.gl-shell * { box-sizing: border-box; }
.gl-shell .zoom { position: absolute; inset: 0; overflow: auto; }
.gl-shell .layer { position: relative; min-height: 100%; display: grid; }
.gl-shell .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.gl-shell .icon { width: 1.25em; height: 1.25em; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.gl-shell :focus { outline: none; }
.gl-shell [data-focusable]:focus-visible, .gl-shell [data-focusable]:focus { outline: var(--focus-ring); outline-offset: 2px; box-shadow: var(--glow-focus); }

/* backdrop: the floor plan the game is played on, dimmed, with one guard cone sweeping */
.gl-shell .backdrop { position: absolute; inset: 0; background-color: #0b0e14; overflow: hidden; }
.gl-shell .backdrop::before { content: ""; position: absolute; inset: 0;
  background-image: linear-gradient(var(--c-floor-grid) 1px, transparent 1px), linear-gradient(90deg, var(--c-floor-grid) 1px, transparent 1px);
  background-size: 48px 48px; background-color: var(--c-floor); opacity: .55;
  -webkit-mask-image: radial-gradient(ellipse at 70% 45%, #000 0%, transparent 75%); mask-image: radial-gradient(ellipse at 70% 45%, #000 0%, transparent 75%); }
.gl-shell .backdrop svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.gl-shell .backdrop .wall { stroke: var(--c-wall); stroke-width: 6; stroke-linecap: square; fill: none; opacity: .5; }
.gl-shell .backdrop .cone { transform-origin: 1032px 300px; animation: gl-sweep 9s ease-in-out infinite alternate; }
.gl-shell .backdrop .guard { fill: #10141b; stroke: #d9677a; stroke-width: 3; }
.gl-shell .backdrop .player { fill: #10141b; stroke: var(--c-player); stroke-width: 3; }
@keyframes gl-sweep { from { transform: rotate(-16deg); } to { transform: rotate(22deg); } }
.gl-shell:not([data-screen="title"]) .backdrop svg { opacity: .2; }
.gl-shell.in-game .backdrop { background: var(--c-scrim); }
.gl-shell.in-game .backdrop::before, .gl-shell.in-game .backdrop svg { display: none; }

/* layout */
.gl-shell .screen { position: relative; min-height: 100%; display: grid; padding: var(--sp-6) clamp(var(--sp-4), 6vw, 96px); gap: var(--sp-5); align-content: start; }
/* safe: content taller than the window scrolls from its top instead of being cut off above it (critic round 2 U17). */
.gl-shell .screen.center { place-items: center; align-content: safe center; }
.gl-shell .head h1 { margin: 0; font-size: var(--fs-xl); line-height: 1.1; }
.gl-shell .head p { margin: var(--sp-1) 0 0; color: var(--c-text-dim); }
.gl-shell .crumb { display: flex; align-items: center; gap: var(--sp-2); color: var(--c-text-dim); font-size: var(--fs-sm);
  text-transform: uppercase; letter-spacing: var(--ls-caps); font-weight: var(--fw-bold); margin-bottom: var(--sp-2); }

/* title */
.gl-shell .title { display: grid; grid-template-columns: minmax(280px, 380px) 1fr; align-content: center; min-height: 100%; gap: var(--sp-6); }
.gl-shell .brand { display: grid; gap: var(--sp-2); margin-bottom: var(--sp-5); }
.gl-shell .mark { display: flex; align-items: center; gap: var(--sp-3); }
.gl-shell .mark svg { width: 44px; height: 44px; }
.gl-shell .brand h1 { margin: 0; font: 800 var(--fs-display)/1 var(--font-ui); letter-spacing: .02em; }
.gl-shell .brand h1 span { color: var(--c-accent); }
.gl-shell .brand p { margin: 0; color: var(--c-text-dim); max-width: 32ch; }
.gl-shell .ver { color: var(--c-text-dim); font: var(--fw-bold) var(--fs-sm) var(--font-mono); }

/* panels, buttons */
.gl-shell .panel { background: color-mix(in srgb, var(--c-bg-1) 94%, transparent); border: var(--bw) solid var(--c-line); border-radius: var(--r-md); padding: var(--sp-3) var(--sp-4); }
.gl-shell .panel-title { margin: 0 0 var(--sp-2); font-size: var(--fs-sm); font-weight: var(--fw-bold); text-transform: uppercase; letter-spacing: var(--ls-caps); color: var(--c-text-dim); }
.gl-shell .menu { display: grid; gap: var(--sp-2); }
.gl-shell .btn { display: flex; align-items: center; gap: var(--sp-3); width: 100%; min-height: var(--hit); padding: var(--sp-2) var(--sp-4);
  font: var(--fw-bold) var(--fs-md) var(--font-ui); color: var(--c-text); text-align: left; cursor: pointer;
  background: var(--c-bg-2); border: var(--bw) solid var(--c-line); border-radius: var(--r-md); transition: background var(--t-fast), border-color var(--t-fast); }
/* Hover only tints the border; the fill belongs to focus, so a hovered and a focused item never both look selected (U32). */
.gl-shell .btn:hover { border-color: color-mix(in srgb, var(--c-line) 40%, var(--c-accent)); }
.gl-shell .btn:focus { background: color-mix(in srgb, var(--c-bg-2) 80%, var(--c-accent)); border-color: var(--c-accent); }
.gl-shell .btn-primary { background: var(--c-accent); color: var(--c-text-on-accent); border-color: var(--c-accent); }
.gl-shell .btn-primary:hover, .gl-shell .btn-primary:focus { background: color-mix(in srgb, var(--c-accent) 85%, white); }
.gl-shell .btn[aria-disabled="true"] { color: var(--c-text-dim); border-style: dashed; background: transparent; cursor: not-allowed; }
.gl-shell .btn-label { flex: 1; display: grid; }
.gl-shell .btn-sub { font-weight: 400; font-size: var(--fs-sm); color: var(--c-text-dim); }
.gl-shell .btn-primary .btn-sub { color: var(--c-text-on-accent); }
.gl-shell .btn.small { width: auto; min-height: 40px; }
.gl-shell .btn.danger:focus, .gl-shell .btn.danger:hover { border-color: var(--c-alert); background: color-mix(in srgb, var(--c-bg-2) 80%, var(--c-alert)); }

/* stars */
.gl-shell .stars { display: inline-flex; gap: 2px; }
.gl-shell .star .icon { width: 1.25em; height: 1.25em; stroke: var(--c-text-dim); }
.gl-shell .star.on .icon { fill: var(--c-star); stroke: var(--c-star); }

/* level select */
.gl-shell .ls { display: grid; grid-template-columns: minmax(220px, 300px) 1fr; gap: var(--sp-5); align-items: start; }
.gl-shell .chapters { display: grid; gap: var(--sp-2); }
.gl-shell .chap { display: grid; grid-template-columns: auto 1fr auto; align-items: center; }
.gl-shell .chap .num { font: var(--fw-bold) var(--fs-sm) var(--font-mono); color: var(--c-text-dim); width: 2.5ch; }
.gl-shell .chap[aria-current="true"] { border-color: var(--c-accent); box-shadow: inset 3px 0 0 var(--c-accent); }
.gl-shell .chap-stars { font: var(--fw-bold) var(--fs-sm) var(--font-mono); color: var(--c-text-dim); display: inline-flex; gap: var(--sp-1); align-items: center; }
.gl-shell .chap-stars .icon { width: 1em; height: 1em; fill: var(--c-star); stroke: var(--c-star); }
.gl-shell .chap-head h2 { margin: 0; font-size: var(--fs-lg); }
.gl-shell .chap-head p { margin: var(--sp-1) 0 0; color: var(--c-text-dim); }
.gl-shell .levels { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: var(--sp-3); margin-top: var(--sp-4); }
.gl-shell .card { display: grid; gap: var(--sp-2); align-content: start; text-align: left; cursor: pointer; padding: var(--sp-4); min-height: 210px;
  font: inherit; color: var(--c-text); background: color-mix(in srgb, var(--c-bg-1) 94%, transparent); border: var(--bw) solid var(--c-line); border-radius: var(--r-md);
  transition: border-color var(--t-fast), background var(--t-fast); }
.gl-shell .card:hover { border-color: color-mix(in srgb, var(--c-line) 40%, var(--c-accent)); }
.gl-shell .card:focus { border-color: var(--c-accent); background: color-mix(in srgb, var(--c-bg-1) 85%, var(--c-accent)); }
.gl-shell .card-top { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-2); }
.gl-shell .card-id { font: var(--fw-bold) var(--fs-sm) var(--font-mono); color: var(--c-text-dim); text-transform: uppercase; }
.gl-shell .card h3 { margin: 0; font-size: var(--fs-lg); }
.gl-shell .card .loc { color: var(--c-text-dim); font-size: var(--fs-sm); }
.gl-shell .goals { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: var(--fs-sm); }
.gl-shell .goals li { display: flex; gap: var(--sp-2); align-items: center; color: var(--c-text-dim); }
.gl-shell .goals li.on { color: var(--c-text); }
.gl-shell .goals .icon { width: 1.1em; height: 1.1em; }
.gl-shell .goals li.on .icon { color: var(--c-star); fill: var(--c-star); }
.gl-shell .goals.badges { margin-top: var(--sp-1); }
.gl-shell .goals.badges li.on .icon { color: var(--c-ok); fill: none; }
.gl-shell .goals.badges li { align-items: flex-start; }
.gl-shell .goals.badges .badge-name { display: grid; }
.gl-shell .goals.badges .badge-cond { font-size: var(--fs-xs, .8em); color: var(--c-text-dim); font-weight: normal; }
.gl-shell .card-foot { display: flex; justify-content: space-between; align-items: center; margin-top: auto; font: var(--fw-bold) var(--fs-sm) var(--font-mono); color: var(--c-text-dim); }
.gl-shell .card-foot span { display: inline-flex; gap: var(--sp-1); align-items: center; }
.gl-shell .card[data-lock="locked"], .gl-shell .card[data-lock="unavailable"] { border-style: dashed; background: transparent; cursor: not-allowed; }
.gl-shell .card[data-lock="locked"] h3, .gl-shell .card[data-lock="unavailable"] h3 { color: var(--c-text-dim); }
.gl-shell .badge { display: inline-flex; align-items: center; gap: var(--sp-1); font-size: var(--fs-sm); font-weight: var(--fw-bold); color: var(--c-text-dim);
  border: var(--bw) solid var(--c-line); border-radius: var(--r-sm); padding: 0 var(--sp-2); }
.gl-shell .badge.ok { color: var(--c-ok); border-color: color-mix(in srgb, var(--c-ok) 50%, var(--c-line)); }

/* pause / dialogs */
.gl-shell .dialog { width: min(460px, 100%); display: grid; gap: var(--sp-4); }
.gl-shell .modal-wrap { position: fixed; inset: 0; display: grid; place-items: center; background: var(--c-scrim); padding: var(--sp-4); z-index: 2; }
.gl-shell .modal { width: min(440px, 100%); display: grid; gap: var(--sp-4); padding: var(--sp-5); background: var(--c-bg-1); border: var(--bw) solid var(--c-line); border-radius: var(--r-lg); }
.gl-shell .modal h2 { margin: 0; font-size: var(--fs-lg); }
.gl-shell .modal p { margin: 0; color: var(--c-text-dim); }
.gl-shell .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-2); }

/* settings */
.gl-shell .tabs { display: flex; gap: var(--sp-2); flex-wrap: wrap; align-items: center; }
.gl-shell .tab { display: inline-flex; align-items: center; gap: var(--sp-2); min-height: var(--hit); padding: 0 var(--sp-4); cursor: pointer;
  font: var(--fw-bold) var(--fs-md) var(--font-ui); color: var(--c-text-dim); background: transparent; border: var(--bw) solid var(--c-line); border-radius: var(--r-round); }
.gl-shell .tab[aria-selected="true"] { color: var(--c-text-on-accent); background: var(--c-accent); border-color: var(--c-accent); }
.gl-shell .tab-hint { color: var(--c-text-dim); font-size: var(--fs-sm); display: inline-flex; gap: var(--sp-1); align-items: center; }
.gl-shell .set { width: min(760px, 100%); display: grid; gap: var(--sp-2); }
.gl-shell .opt { display: grid; grid-template-columns: 1fr minmax(200px, 300px); align-items: center; gap: var(--sp-4); min-height: 56px; width: 100%;
  padding: var(--sp-2) var(--sp-4); font: inherit; color: var(--c-text); text-align: left; cursor: pointer;
  background: color-mix(in srgb, var(--c-bg-1) 94%, transparent); border: var(--bw) solid var(--c-line); border-radius: var(--r-md); }
.gl-shell .opt:focus { border-color: var(--c-accent); background: color-mix(in srgb, var(--c-bg-1) 85%, var(--c-accent)); }
.gl-shell .opt-label { display: grid; }
.gl-shell .opt-label b { font-weight: var(--fw-bold); }
.gl-shell .opt-label small { color: var(--c-text-dim); font-size: var(--fs-sm); }
.gl-shell .opt-ctl { display: flex; align-items: center; justify-content: flex-end; gap: var(--sp-3); font: var(--fw-bold) var(--fs-md) var(--font-mono); }
.gl-shell .slider { position: relative; flex: 1; height: 8px; border-radius: var(--r-round); background: var(--c-bg-2); border: var(--bw) solid var(--c-line); }
.gl-shell .slider i { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--c-accent); }
.gl-shell .slider b { position: absolute; top: 50%; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; background: var(--c-text); border: 2px solid var(--c-bg-0); }
.gl-shell .opt[aria-disabled="true"] .slider i { background: var(--c-text-dim); }
.gl-shell .slide-ctl { flex: 1; display: flex; align-items: center; gap: var(--sp-3); }
.gl-shell .val { min-width: 4.5ch; text-align: right; }
.gl-shell .switch { display: inline-flex; align-items: center; gap: var(--sp-2); }
.gl-shell .switch i { position: relative; width: 44px; height: 24px; border-radius: var(--r-round); background: var(--c-bg-2); border: var(--bw) solid var(--c-line); }
.gl-shell .switch i::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--c-text-dim); transition: left var(--t-fast); }
.gl-shell .opt[aria-checked="true"] .switch i { background: var(--c-accent); border-color: var(--c-accent); }
.gl-shell .opt[aria-checked="true"] .switch i::after { left: 23px; background: var(--c-text-on-accent); }
.gl-shell .choice { display: inline-flex; align-items: center; gap: var(--sp-2); }
.gl-shell .chev { color: var(--c-text-dim); }
.gl-shell .swatches { display: flex; gap: var(--sp-3); flex-wrap: wrap; font-size: var(--fs-sm); font-family: var(--font-ui); }
.gl-shell .sw { display: inline-flex; align-items: center; gap: var(--sp-1); }
.gl-shell .sw i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; display: grid; place-items: center; font: 800 10px/1 var(--font-ui); font-style: normal; color: inherit; }
.gl-shell .group-title { margin: var(--sp-4) 0 var(--sp-1); font-size: var(--fs-sm); font-weight: var(--fw-bold); text-transform: uppercase; letter-spacing: var(--ls-caps); color: var(--c-text-dim); }
.gl-shell .binds { width: min(760px, 100%); border-collapse: separate; border-spacing: 0 var(--sp-1); }
.gl-shell .binds th { text-align: left; font-size: var(--fs-sm); color: var(--c-text-dim); text-transform: uppercase; letter-spacing: var(--ls-caps); padding: 0 var(--sp-4); }
.gl-shell .binds td { padding: var(--sp-2) var(--sp-4); background: color-mix(in srgb, var(--c-bg-1) 94%, transparent); border-top: var(--bw) solid var(--c-line); border-bottom: var(--bw) solid var(--c-line); }
.gl-shell .binds td:first-child { border-left: var(--bw) solid var(--c-line); border-radius: var(--r-md) 0 0 var(--r-md); font-weight: var(--fw-bold); }
.gl-shell .binds td:last-child { border-right: var(--bw) solid var(--c-line); border-radius: 0 var(--r-md) var(--r-md) 0; }
.gl-shell .binds td > span { display: inline-flex; gap: var(--sp-1); flex-wrap: wrap; }
.gl-shell .note { color: var(--c-text-dim); font-size: var(--fs-sm); display: flex; gap: var(--sp-2); align-items: center; }

/* glyphs */
.gl-shell .glyph { display: inline-grid; grid-auto-flow: column; place-items: center; min-width: 28px; height: 28px; padding: 0 var(--sp-2); gap: 2px;
  font: var(--fw-bold) var(--fs-sm)/1 var(--font-mono); color: var(--c-text); background: var(--c-bg-2);
  border: var(--bw) solid var(--c-line); border-bottom-width: 3px; border-radius: var(--r-sm); white-space: nowrap; }
.gl-shell .glyph-pad { border-radius: var(--r-round); border-bottom-width: var(--bw); }
.gl-shell .glyph .face { width: 1.2em; height: 1.2em; min-width: 20px; min-height: 20px; }
.gl-shell .glyph .face circle { fill: none; stroke: var(--c-text-dim); stroke-width: 1.5; }
.gl-shell .glyph .face circle.on { fill: var(--c-text); stroke: var(--c-text); }
.gl-shell[data-input="kbd"] .hint-pad, .gl-shell[data-input="pad"] .hint-kbd { display: none; }
.gl-shell .hints { display: flex; gap: var(--sp-5); flex-wrap: wrap; color: var(--c-text-dim); font-size: var(--fs-sm); }
.gl-shell .hints > span, .gl-shell .hints > .hint { display: inline-flex; align-items: center; gap: var(--sp-2); }
.gl-shell .hint { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: default; }
.gl-shell .hint[data-hint="Escape"] { cursor: pointer; }
.gl-shell .hint[data-hint="Escape"]:hover { color: var(--c-text); }

/* one-time setup card */
.gl-shell .setup { width: min(560px, 100%); }
.gl-shell .setup-body { display: grid; gap: var(--sp-3); }
.gl-shell .setup-diff { display: grid; gap: var(--sp-2); }
.gl-shell .setup-diff .btn.on { border-color: var(--c-accent); box-shadow: inset 3px 0 0 var(--c-accent); }

/* pause: menu left, map, briefing and controls right */
.gl-shell .pause-grid { display: grid; grid-template-columns: minmax(260px, 340px) minmax(0, 760px); gap: var(--sp-5); align-items: start; width: min(1180px, 100%); }
.gl-shell .pause-grid .dialog { width: 100%; }
.gl-shell .pause-side { display: grid; gap: var(--sp-3); min-width: 0; }
.gl-shell .pause-body { display: grid; gap: var(--sp-3); max-height: calc(100vh - 220px); overflow: auto; }
.gl-shell .pause-map svg { display: block; width: 100%; height: auto; max-height: 52vh; }
.gl-shell .pause-obj { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-1); }
.gl-shell .pause-obj li { display: flex; align-items: center; gap: var(--sp-2); }
.gl-shell .pause-obj li .icon { width: 1em; height: 1em; color: var(--c-text-dim); }
.gl-shell .pause-obj li.done { color: var(--c-text-dim); text-decoration: line-through; }
.gl-shell .pause-obj li.done .icon { color: var(--c-ok); }
.gl-shell .pause-obj li.now { font-weight: var(--fw-bold); }
.gl-shell .pause-obj li.now .icon { color: var(--c-star); }
.gl-shell .pause-body .dossier { rotate: 0deg; animation: none; }
.gl-shell .pause-lines p { margin: 0 0 var(--sp-1); }
.gl-shell .pause-lines p.motif { font: italic calc(22px * var(--txt)) var(--font-hand); color: #a9c9e6; }
.gl-shell .intel-row { display: grid; gap: 2px; padding: var(--sp-2) 0; border-bottom: var(--bw) solid var(--c-line); }
.gl-shell .intel-row p { margin: 0; }
@media (max-width: 980px) { .gl-shell .pause-grid { grid-template-columns: 1fr; } }

/* side card for minor pickups: never pauses, closes itself */
/* .side-card.paper: the paper rule below sets position: relative, which would drop the card into the flow. */
.gl-shell .side-card.paper { position: fixed; right: var(--sp-5); top: 50%; transform: translateY(-50%); width: min(300px, calc(100vw - 2 * var(--sp-5))); display: grid; gap: var(--sp-1);
  padding: var(--sp-3) var(--sp-4); border-radius: 3px; font: calc(15px * var(--txt))/1.4 var(--font-type); animation: gl-fadeup .35s both; pointer-events: none; }
.gl-shell .side-card p { margin: 0; }
.gl-shell .side-card .side-head { display: flex; align-items: center; gap: var(--sp-2); font: 700 var(--fs-sm) var(--font-ui); letter-spacing: .1em; text-transform: uppercase; color: var(--ink-dim); }
.gl-shell .side-card small { color: var(--ink-dim); font: 600 calc(13px * var(--txt)) var(--font-ui); }

/* credits, toast */
.gl-shell .credits { width: min(620px, 100%); display: grid; gap: var(--sp-4); }
.gl-shell .credits dl { margin: 0; display: grid; grid-template-columns: max-content 1fr; gap: var(--sp-2) var(--sp-5); }
.gl-shell .credits dt { color: var(--c-text-dim); font-size: var(--fs-sm); text-transform: uppercase; letter-spacing: var(--ls-caps); font-weight: var(--fw-bold); padding-top: 2px; }
.gl-shell .credits dd { margin: 0; }
.gl-shell .toast { position: fixed; right: var(--sp-5); bottom: var(--sp-5); z-index: 3; display: flex; align-items: center; gap: var(--sp-3); max-width: 420px;
  padding: var(--sp-3) var(--sp-4); background: var(--c-bg-1); border: var(--bw) solid var(--c-line); border-left: 4px solid var(--c-accent); border-radius: var(--r-sm); }
.gl-shell .toast.warn { border-left-color: var(--c-warn); } .gl-shell .toast.warn .icon { color: var(--c-warn); }
.gl-shell .toast.ok { border-left-color: var(--c-ok); } .gl-shell .toast.ok .icon { color: var(--c-ok); }

/* map backdrop: the real floor plan, dimmed, one guard cone sweeping */
.gl-shell .backdrop.map .plan { position: absolute; inset: 5% 3% 5% 36%; opacity: .5; }
.gl-shell .backdrop.map .plan svg { width: 100%; height: 100%; }
.gl-shell:not([data-screen="title"]) .backdrop.map .plan { opacity: .15; }
.gl-shell.in-game .backdrop.map .plan { display: none; }
@media (max-width: 760px) { .gl-shell .backdrop.map .plan { inset: 0; opacity: .25; } }

/* story screens: paper, ink, stamps */
.gl-shell {
  --paper: #e9e2cf; --paper-cool: #e3e1d8; --ink: #1f1d1a; --ink-dim: #4f4a40; --lantern: #1f4f73; --pencil: #45464a;
  --carbon: #34488a; --stamp: #2d5a86; --hl: rgba(217, 180, 95, .6); --exit: #9db35c;
  --font-type: "Nimbus Mono PS", "Courier New", "Liberation Mono", "DejaVu Sans Mono", monospace;
  --font-hand: "Z003", "URW Chancery L", "Segoe Print", "Noto Serif", "DejaVu Serif", Georgia, serif;
  --font-serif: "Noto Serif", "DejaVu Serif", Georgia, serif;
}
.gl-shell[data-screen="briefing"].in-game .backdrop { background: rgba(6, 8, 12, .7); }
.gl-shell[data-screen="caught"].in-game .backdrop { background: linear-gradient(transparent 45%, rgba(6, 8, 12, .8)); }
.gl-shell[data-screen="document"].in-game .backdrop { background: rgba(6, 8, 12, .72); }
.gl-shell .paper { position: relative; color: var(--ink); background-color: var(--paper);
  background-image: radial-gradient(120% 90% at 30% 20%, rgba(255,255,255,.35), rgba(0,0,0,.06));
  box-shadow: 0 1px 0 rgba(255,255,255,.4) inset, 0 18px 40px rgba(0,0,0,.55), 0 2px 6px rgba(0,0,0,.4); }
.gl-shell .hand { font-family: var(--font-hand); font-style: italic; color: var(--lantern); font-size: calc(19px * var(--txt)); line-height: 1.25; }
.gl-shell mark.hl { color: inherit; background-color: transparent; padding: 0 2px; background-repeat: no-repeat; background-size: 100% 100%;
  background-image: linear-gradient(transparent 14%, var(--hl) 14%, var(--hl) 90%, transparent 90%); animation: gl-swipe .7s ease both; }
.gl-shell .stamp { position: absolute; display: inline-block; padding: 4px 10px; border: 3px solid currentColor; border-radius: 4px;
  font: 800 18px/1 var(--font-ui); letter-spacing: .14em; text-transform: uppercase; color: var(--stamp); opacity: .88;
  transform: rotate(var(--r, -8deg)); animation: gl-stamp .45s cubic-bezier(.2,.8,.3,1.2) both; }
.gl-shell .stamp.red { color: #a3343f; }
.gl-shell .who { display: inline-flex; align-items: center; gap: var(--sp-2); font: 700 var(--fs-sm) var(--font-ui); letter-spacing: .14em; color: var(--c-accent); text-transform: uppercase; }
.gl-shell .tag { font-size: var(--fs-sm); color: var(--c-text-dim); border: var(--bw) solid var(--c-line); border-radius: 4px; padding: 0 4px; margin-left: var(--sp-1); }
@keyframes gl-fadeup { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes gl-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes gl-swipe { from { background-size: 0% 100%; } to { background-size: 100% 100%; } }
@keyframes gl-stamp { 0% { opacity: 0; transform: scale(1.8) rotate(var(--r, -8deg)); } 60% { opacity: 1; transform: scale(.94) rotate(var(--r, -8deg)); } 100% { opacity: .88; transform: scale(1) rotate(var(--r, -8deg)); } }
@keyframes gl-print { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }

/* briefing: dossier card left, Lantern's lines, the map still and objectives right */
.gl-shell .story-brief { align-content: safe center; padding-block: var(--sp-5); }
.gl-shell .brief-grid { display: grid; grid-template-columns: minmax(380px, 600px) minmax(340px, 520px); gap: var(--sp-5); justify-content: center; align-items: start; }
.gl-shell .dossier { padding: var(--sp-4) var(--sp-5) var(--sp-5); border-radius: 3px; rotate: -.6deg; font: calc(15px * var(--txt))/1.4 var(--font-type); animation: gl-fadeup .45s both; }
.gl-shell .dossier .card-head { display: flex; align-items: center; gap: var(--sp-2); padding-bottom: var(--sp-2); border-bottom: 2px solid var(--ink); margin-bottom: var(--sp-2); }
.gl-shell .dossier .card-head .org { flex: 1; font: 700 var(--fs-sm) var(--font-ui); letter-spacing: .12em; text-transform: uppercase; }
.gl-shell .dossier .card-head .ref { font: 700 calc(20px * var(--txt)) var(--font-type); }
.gl-shell .dossier .fld { display: grid; grid-template-columns: 92px 1fr; gap: var(--sp-3); padding: 6px 0; border-bottom: 1px dashed rgba(31,29,26,.3); }
.gl-shell .dossier .fld.last { border-bottom: 0; }
.gl-shell .dossier .fld > span:first-child { font: 700 calc(13px * var(--txt)) var(--font-ui); letter-spacing: .1em; text-transform: uppercase; color: var(--ink-dim); padding-top: 2px; }
.gl-shell .dossier .dl { margin: 0; padding-left: 1.4em; }
.gl-shell .dossier .pay { width: 100%; border-collapse: collapse; }
.gl-shell .dossier .pay td { padding: 2px 0; vertical-align: top; }
.gl-shell .dossier .pay .st { white-space: nowrap; color: #6a5114; padding-right: var(--sp-2); }
.gl-shell .dossier .pay .amt { text-align: right; font-weight: 700; white-space: nowrap; padding-left: var(--sp-2); }
.gl-shell .dossier .margin-note { margin: var(--sp-3) 0 0 auto; width: min(260px, 60%); transform: rotate(-2deg); }
.gl-shell .dossier .margin-note .hand { display: block; }
.gl-shell .dossier .sig { display: inline-flex; align-items: center; gap: var(--sp-1); color: var(--lantern); }
.gl-shell .dossier .stamp { left: var(--sp-5); bottom: var(--sp-5); }
.gl-shell .brief-side { display: grid; gap: var(--sp-3); }
.gl-shell .brief-panel { padding: var(--sp-4) var(--sp-5); background: rgba(10, 13, 19, .92); border: var(--bw) solid var(--c-line); border-radius: var(--r-lg); }
.gl-shell .brief-panel .hdr { display: flex; justify-content: space-between; gap: var(--sp-3); font: 700 var(--fs-sm) var(--font-mono); color: var(--c-text-dim); letter-spacing: .06em; margin-bottom: var(--sp-3); }
.gl-shell .brief-panel p { margin: 0 0 var(--sp-2); font-size: var(--fs-lg); line-height: 1.3; animation: gl-fadeup .5s ease both; }
.gl-shell .brief-panel p.motif { font: italic calc(26px * var(--txt)) var(--font-hand); color: #a9c9e6; margin-top: var(--sp-3); }
.gl-shell .still { margin: 0; position: relative; padding: var(--sp-2); background: rgba(10, 13, 19, .92); border: var(--bw) solid var(--c-line); border-radius: var(--r-md); }
.gl-shell .still-map svg { display: block; width: 100%; height: auto; max-height: 220px; }
.gl-shell .still figcaption { margin-top: var(--sp-1); color: var(--exit); font: 700 var(--fs-sm) var(--font-mono); animation: gl-fade .4s both; }
.gl-shell .mapstill .exit-n { animation: gl-fade .4s both; }
.gl-shell .brief-obj { padding: var(--sp-3) var(--sp-4); background: rgba(10, 13, 19, .92); border: var(--bw) solid var(--c-line); border-radius: var(--r-md); }
.gl-shell .brief-obj ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-1); }
.gl-shell .brief-obj li { display: flex; align-items: center; gap: var(--sp-2); }
.gl-shell .brief-obj li .icon { color: var(--c-text-dim); width: 1em; height: 1em; }
.gl-shell .brief-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); margin-top: var(--sp-3); }
.gl-shell .brief-foot .btn { width: auto; min-width: 180px; }
@media (max-height: 820px) {
  .gl-shell .story-brief { padding-block: var(--sp-3); }
  .gl-shell .brief-side { gap: var(--sp-2); }
  .gl-shell .brief-panel { padding: var(--sp-3) var(--sp-4); }
  .gl-shell .brief-panel p { font-size: var(--fs-md); margin-bottom: var(--sp-1); }
  .gl-shell .brief-panel p.motif { margin-top: var(--sp-2); }
  .gl-shell .still-map svg { max-height: 150px; }
  .gl-shell .brief-obj { padding: var(--sp-2) var(--sp-4); }
}

/* document reading */
/* One centred column: crumb, paper, then the close row under it (critic round 2 U29). */
.gl-shell .doc-wrap { display: grid; gap: var(--sp-4); width: min(900px, 100%); justify-items: center; }
.gl-shell .doc-wrap > .crumb { margin-bottom: 0; }
.gl-shell .doc-body { display: flex; gap: var(--sp-5); align-items: flex-start; justify-content: center; flex-wrap: wrap; }
.gl-shell .doc-paper { width: min(460px, 100%); padding: var(--sp-4) var(--sp-5); border-radius: 3px; rotate: -1.2deg; font: calc(17px * var(--txt))/1.45 var(--font-type); animation: gl-fadeup .45s both; }
.gl-shell .doc-paper h6 { margin: 0 0 var(--sp-2); font: 700 var(--fs-sm) var(--font-ui); letter-spacing: .12em; color: var(--ink-dim); text-transform: uppercase; }
.gl-shell .doc-paper p { margin: 0; }
.gl-shell .doc-stubs { background-color: var(--paper-cool); }
.gl-shell .doc-stubs .row { display: grid; grid-template-columns: 56px 1fr 110px; gap: var(--sp-2); padding: 5px 0; border-bottom: 1px dashed rgba(52,72,138,.45); color: var(--carbon); }
.gl-shell .doc-stubs .row .amt { text-align: right; font-weight: 700; }
.gl-shell .doc-stubs .row.blank span + span { color: transparent; border-bottom: 1.5px solid var(--carbon); }
.gl-shell .doc-stubs .sigs { margin-top: var(--sp-2); font: italic calc(18px * var(--txt)) var(--font-hand); color: var(--carbon); }
.gl-shell .doc-sticky { background-color: #f0e3a0; width: min(340px, 100%); rotate: 2deg; }
.gl-shell .doc-slip { background-color: #f3e6e6; }
.gl-shell .doc-label { background-color: #c9b386; font-weight: 700; text-transform: uppercase; }
.gl-shell .doc-whiteboard { background-color: #eef1f3; color: #1d3f8a; font-family: var(--font-hand); font-size: calc(22px * var(--txt)); }
.gl-shell .doc-sign { background-color: #2f6b3b; color: #f2f5ef; font-family: var(--font-ui); font-weight: 800; letter-spacing: .06em; }
.gl-shell .doc-sign mark.hl { color: #14110a; }
.gl-shell .doc-term { width: min(560px, 100%); padding: var(--sp-3) var(--sp-4); background: #0c1a1f; border: 1px solid #24505a; border-radius: var(--r-md);
  font: calc(16px * var(--txt))/1.6 var(--font-mono); color: #9fe3ee; animation: gl-fade .4s both; }
.gl-shell .doc-term .bar { display: flex; justify-content: space-between; color: #6fb3c0; font-size: var(--fs-sm); border-bottom: 1px solid #24505a; padding-bottom: 6px; margin-bottom: var(--sp-2); }
.gl-shell .doc-term .tl { animation: gl-fade .2s both; }
.gl-shell .doc-term mark.hl { color: #071216; --hl: #d9b45f; }
.gl-shell .doc-term .cur::after { content: "_"; animation: gl-fade .8s steps(1) infinite alternate; }
.gl-shell .readnote { width: min(300px, 100%); padding: var(--sp-3) var(--sp-4); background: var(--c-bg-1); border: var(--bw) solid var(--c-line); border-left: 3px solid #d9b45f; border-radius: var(--r-md); animation: gl-fadeup .5s .3s both; }
.gl-shell .readnote p { margin: var(--sp-1) 0; }
.gl-shell .readnote mark.hl { color: #14110a; --hl: #d9b45f; }
.gl-shell .readnote .later { border-top: var(--bw) solid var(--c-line); padding-top: var(--sp-2); animation: gl-fadeup .5s 1.4s both; }
.gl-shell .readnote small { color: var(--c-text-dim); font-weight: var(--fw-bold); letter-spacing: var(--ls-caps); text-transform: uppercase; font-size: var(--fs-sm); }
.gl-shell .doc-foot { display: flex; justify-content: center; align-items: center; gap: var(--sp-5); }
.gl-shell .doc-foot .btn { width: auto; }

/* debrief: the win card is the receipt */
.gl-shell .story-debrief { align-content: safe center; padding-block: var(--sp-5); }
.gl-shell .debrief { display: flex; gap: var(--sp-6); align-items: flex-start; justify-content: center; flex-wrap: wrap; }
.gl-shell .dpanel { width: min(470px, 100%); padding: var(--sp-4) var(--sp-5); background: var(--c-bg-1); border: var(--bw) solid var(--c-line); border-radius: var(--r-lg); display: grid; gap: 2px; }
.gl-shell .dpanel h3 { margin: 0; font-size: var(--fs-sm); letter-spacing: .1em; text-transform: uppercase; color: var(--c-text-dim); }
.gl-shell .dpanel .t { font: 400 calc(30px * var(--txt)) var(--font-serif); }
.gl-shell .dstars { display: flex; gap: var(--sp-3); align-items: center; margin: var(--sp-1) 0 var(--sp-2); }
.gl-shell .stars.big .icon { width: 36px; height: 36px; }
.gl-shell .srow { display: grid; grid-template-columns: 20px 1fr auto; gap: var(--sp-2); padding: 3px 0; align-items: center; }
.gl-shell .srow .ok { color: var(--c-ok); } .gl-shell .srow .no { color: var(--c-alert); } .gl-shell .srow .skip { color: var(--c-text-dim); }
.gl-shell .srow.off { color: var(--c-text-dim); }
.gl-shell .srow .dim, .gl-shell .dim { color: var(--c-text-dim); font-size: var(--fs-sm); }
.gl-shell .dpanel .rule { border-top: var(--bw) solid var(--c-line); margin: var(--sp-2) 0; }
.gl-shell .dstats { display: flex; gap: var(--sp-4); flex-wrap: wrap; margin: var(--sp-2) 0 var(--sp-3); color: var(--c-text-dim); font: var(--fw-bold) var(--fs-sm) var(--font-mono); }
.gl-shell .dstats span { display: inline-flex; gap: var(--sp-1); align-items: center; }
.gl-shell .rcpt-wrap { filter: drop-shadow(0 16px 30px rgba(0,0,0,.6)); }
/* The receipt fits the viewport: it scrolls inside itself instead of pushing the page past 900 px. */
.gl-shell .rcpt { position: relative; width: min(390px, 100%); max-height: calc(100vh - 2 * var(--sp-5)); overflow-y: auto; padding: 26px 26px 30px;
  font: calc(15px * var(--txt))/1.45 var(--font-type); color: var(--ink); background-color: #efeadc;
  -webkit-mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 14px 51% repeat-x, conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / 14px 51% repeat-x;
          mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 14px 51% repeat-x, conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / 14px 51% repeat-x;
  animation: gl-print 1.1s steps(14) both; }
.gl-shell .rcpt .c { text-align: center; }
.gl-shell .rcpt .brandline { display: flex; justify-content: center; gap: var(--sp-2); align-items: center; letter-spacing: .16em; }
.gl-shell .rcpt .dimink { color: var(--ink-dim); }
.gl-shell .rcpt .hr { border-top: 1.5px dashed rgba(31,29,26,.5); margin: var(--sp-2) 0; }
.gl-shell .rcpt .li { display: flex; gap: 6px; }
.gl-shell .rcpt .li .lead { flex: 1; min-width: 12px; border-bottom: 1.5px dotted rgba(31,29,26,.45); transform: translateY(-5px); }
.gl-shell .rcpt .li .v { white-space: nowrap; }
.gl-shell .rcpt .li.lost { color: #5e584c; }
.gl-shell .rcpt .li.lost .v { text-decoration: line-through; }
.gl-shell .rcpt .li.tot { font-weight: 700; font-size: calc(17px * var(--txt)); }
.gl-shell .rcpt .remark { font: italic calc(19px * var(--txt))/1.25 var(--font-hand); color: var(--lantern); margin: 4px 0 6px; }
/* Tally's pencil: hand font in graphite with a tick, so it never reads as the Office's print (critic round 2 W4). */
.gl-shell .tally { font: calc(21px * var(--txt))/1.2 var(--font-hand); color: #55555a; margin-top: var(--sp-2); transform: rotate(-2deg); text-decoration: underline 1.5px rgba(85,85,90,.55); text-underline-offset: 4px; }
.gl-shell .tally::before { content: "\\2713  "; }
.gl-shell .rcpt .rcpt-note { margin: 2px 0 6px auto; width: 85%; transform: rotate(-1.5deg); text-align: right; }
.gl-shell .rcpt .rcpt-note .hand { display: block; }
.gl-shell .rcpt .rcpt-note .sig { display: inline-flex; align-items: center; gap: var(--sp-1); color: var(--lantern); }
.gl-shell .carbon { width: min(390px, 100%); margin-top: -4px; padding: 12px 26px 16px; background: #d9deea; color: var(--carbon); font-family: var(--font-mono); font-size: calc(14px * var(--txt)); transform: rotate(.6deg); border-radius: 0 0 3px 3px; }
.gl-shell .carbon .carbon-face { font-style: italic; margin-bottom: var(--sp-2); }
.gl-shell .carbon.turned .carbon-face { display: none; }
.gl-shell .carbon .c { text-align: center; }
.gl-shell .carbon .li { display: flex; gap: 6px; }
.gl-shell .carbon .li .lead { flex: 1; min-width: 12px; border-bottom: 1.5px dotted rgba(52,72,138,.45); transform: translateY(-5px); }
.gl-shell .carbon .li.odd { font-weight: 700; }
.gl-shell .carbon-back:not([hidden]) { animation: gl-fadeup .5s both; }
.gl-shell .dossier .drop { font-style: italic; font-size: var(--fs-sm); margin: 2px 0 var(--sp-2); color: var(--ink-dim); }
.gl-shell .caught-quote { margin: 0; font-style: italic; }
/* Story round 3: the Office's stamp and small print, Tally's pencil on the card, the stacked carbons, the uncounted line. */
.gl-shell .dossier .office-stamp { display: inline-block; margin: 0 0 var(--sp-2); padding: 1px 8px; border: 2px solid var(--stamp, #a3322a); color: var(--stamp, #a3322a); font: 700 var(--fs-sm) var(--font-mono); text-transform: uppercase; letter-spacing: .05em; transform: rotate(-2deg); }
.gl-shell .dossier .clause { margin-top: var(--sp-2); font-size: calc(11px * var(--txt)); }
.gl-shell .dossier .card-pencil { margin: var(--sp-2) 0 0 var(--sp-3); }
.gl-shell .carbon .tally.column { float: right; margin: 0 0 0 var(--sp-3); text-decoration: none; transform: rotate(1deg); text-align: right; }
/* Story round 4: the column grows the carbon instead of running off it (S4-14); an unplayed contract is a blank line. */
.gl-shell .carbon-back::after { content: ""; display: block; clear: both; }
.gl-shell .carbon .tally.column .blank { min-width: 4ch; border-bottom: 1.5px solid rgba(85,85,90,.45); height: 1.1em; }
.gl-shell .chapter-close { display: grid; justify-items: center; gap: var(--sp-4); width: min(760px, 100%); margin: 0 auto; padding: var(--sp-5) var(--sp-6); text-align: center; background: rgba(12, 14, 20, .94); border-radius: 6px; box-shadow: 0 8px 32px rgba(0,0,0,.5); }
.gl-shell .chapter-close .fan { position: relative; display: flex; justify-content: center; gap: 0; padding: var(--sp-4) 0; }
.gl-shell .chapter-close .fan-carbon { position: relative; width: 132px; margin: 0 -14px; padding: 14px 10px 18px; background: #d9deea; color: var(--carbon); font-family: var(--font-mono); rotate: var(--r); box-shadow: 0 2px 6px rgba(0,0,0,.35); animation: gl-fadeup .45s both; animation-delay: calc(var(--i) * .18s); }
.gl-shell .chapter-close .fan-carbon.blank { opacity: .55; }
.gl-shell .chapter-close .fan-carbon.blank .amt { font-size: calc(13px * var(--txt)); font-weight: 400; font-style: italic; }
.gl-shell .chapter-close .fan-carbon .amt { font-size: calc(18px * var(--txt)); font-weight: 700; margin-top: var(--sp-2); }
.gl-shell .chapter-close .fan-carbon .tick { position: absolute; top: 4px; right: 8px; font-size: calc(22px * var(--txt)); color: #55555a; }
.gl-shell .chapter-close .next-card { position: relative; display: grid; gap: 2px; padding: var(--sp-3) var(--sp-5) 46px; background: var(--paper, #efe8d8); color: #1f1d1a; min-width: 320px; animation: gl-fadeup .5s both .7s; }
.gl-shell .chapter-close .next-card .stamp { right: 10px; bottom: 6px; font-size: calc(12px * var(--txt)); }
.gl-shell .chapter-close .close-line { margin: 0; }
.gl-shell .carbon .tally.column::before { content: none; }
.gl-shell .rcpt .uncounted { margin: 2px 0 6px; font-size: calc(13px * var(--txt)); }
.gl-shell .caught-margin { margin: var(--sp-2) 0 0 auto; width: max-content; transform: rotate(-2deg); display: flex; gap: var(--sp-2); align-items: center; color: var(--lantern); }
.gl-shell .rcpt .stamp-row { position: relative; height: 48px; }
.gl-shell .rcpt .stamp-row .stamp { right: 8px; top: 8px; }

/* caught: the frozen scene stays visible above the card */
.gl-shell .story-caught { align-content: end; justify-items: center; padding-bottom: var(--sp-6); }
.gl-shell .caught-card { width: min(640px, 100%); display: grid; gap: var(--sp-3); padding: var(--sp-4) var(--sp-5); background: rgba(17, 22, 31, .96);
  border: var(--bw) solid var(--c-line); border-top: 3px solid var(--c-alert); border-radius: var(--r-lg); animation: gl-fadeup .3s both; }
.gl-shell .caught-head { display: flex; align-items: center; gap: var(--sp-2); color: var(--c-alert); }
.gl-shell .caught-head h1 { margin: 0; font-size: var(--fs-xl); color: var(--c-text); }
.gl-shell .caught-line { margin: 0; font-size: var(--fs-lg); }
.gl-shell .caught-tip { margin: 0; color: var(--c-text-dim); }
.gl-shell .caught-tip b { color: var(--c-warn); text-transform: uppercase; letter-spacing: var(--ls-caps); font-size: var(--fs-sm); }
.gl-shell .caught-acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: var(--sp-2); }

/* floating toasts (intel added) */
.gl-shell.gl-float { pointer-events: none; z-index: 1001; background: none; }
.gl-shell.gl-float .toast { pointer-events: auto; animation: gl-fadeup .35s both; }
/* Run cards (host toasts, Lantern's radio, side cards) never draw over pause, documents, caught or the debrief (U3-3). */
html[data-shell-open="true"] .gl-shell.gl-float .toast.run, html[data-shell-open="true"] .gl-shell.gl-float .toast.radio, html[data-shell-open="true"] .gl-shell.gl-float .side-card { visibility: hidden; }
.gl-shell .intel-rows { border-collapse: collapse; font: var(--fs-sm) var(--font-mono); margin: var(--sp-1) 0; }
.gl-shell .intel-rows td { padding: 1px var(--sp-2) 1px 0; }
.gl-shell .schedule { margin-bottom: var(--sp-3); font-size: var(--fs-sm); }
.gl-shell .schedule .rail { display: flex; align-items: center; gap: var(--sp-2); font: var(--fw-bold) var(--fs-sm) var(--font-mono); }
.gl-shell .schedule .bar { position: relative; flex: 1; height: 4px; margin: 1.4em 0 .4em; background: var(--c-line, #3a4352); border-radius: 2px; }
.gl-shell .schedule .tick { position: absolute; top: -5px; width: 2px; height: 14px; margin-left: -1px; background: var(--c-text-dim); }
.gl-shell .schedule .tick.done, .gl-shell .schedule .tick.early { opacity: .45; }
.gl-shell .schedule .tick.next { background: var(--c-warn); }
.gl-shell .schedule .needle { position: absolute; top: -8px; width: 3px; height: 20px; margin-left: -1px; background: var(--c-warn); }
.gl-shell .schedule .needle span { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); white-space: nowrap; color: var(--c-warn); }
.gl-shell .schedule .rows { list-style: none; margin: var(--sp-1) 0 0; padding: 0; display: grid; gap: 2px; }
.gl-shell .schedule .rows b { font-family: var(--font-mono); margin-right: var(--sp-2); }
.gl-shell .schedule .rows li.done, .gl-shell .schedule .rows li.early { color: var(--c-text-dim); text-decoration: line-through; }
.gl-shell .schedule .rows li.next { color: var(--c-warn); }
.gl-shell .toast-body { display: grid; }
.gl-shell .toast-body small { color: var(--c-accent); font-weight: var(--fw-bold); letter-spacing: var(--ls-caps); text-transform: uppercase; font-size: var(--fs-sm); }
.gl-shell .toast .icon { color: var(--c-accent); }

@media (max-width: 980px) {
  .gl-shell .brief-grid { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 760px) {
  .gl-shell .title, .gl-shell .ls { grid-template-columns: 1fr; }
  .gl-shell .title .art { display: none; }
  .gl-shell .opt { grid-template-columns: 1fr; }
  .gl-shell .screen { padding: var(--sp-5) var(--sp-4); }
}
.gl-shell[data-reduced-motion] *, .gl-shell[data-reduced-motion] *::before, .gl-shell[data-reduced-motion] *::after { transition: none !important; animation: none !important; }
@media (prefers-reduced-motion: reduce) { .gl-shell *, .gl-shell *::before, .gl-shell *::after { transition: none !important; animation: none !important; } }

/* critic round 3 (UX) */
.gl-shell .more-cue { display: none; position: fixed; left: 0; right: 0; bottom: 0; z-index: 4; pointer-events: none; padding: 28px 0 10px; text-align: center;
  font: 700 var(--fs-sm) var(--font-ui); letter-spacing: var(--ls-caps); text-transform: uppercase; color: var(--c-text-dim);
  background: linear-gradient(to bottom, transparent, color-mix(in srgb, var(--c-bg-0, #0b0e14) 92%, transparent) 60%); }
.gl-shell .more-cue .icon { width: 1.1em; height: 1.1em; vertical-align: -0.2em; margin-right: 4px; }
.gl-shell[data-more] .more-cue { display: block; }
.gl-shell .pause-body[data-more]::after { content: "\\2304  more"; position: sticky; bottom: 0; display: block; padding: 24px 0 4px; margin-top: -24px; text-align: center; pointer-events: none;
  font: 700 var(--fs-sm) var(--font-ui); letter-spacing: var(--ls-caps); text-transform: uppercase; color: var(--c-text-dim);
  background: linear-gradient(to bottom, transparent, var(--c-bg-1) 65%); }
/* Pause: top-anchored and a fixed-height tab body, so switching tabs never moves the menu under the cursor (U3-7). */
.gl-shell .screen.pause-top { align-content: start; justify-items: center; padding-top: clamp(24px, 8vh, 96px); }
.gl-shell .pause-top .pause-body { height: calc(100vh - clamp(24px, 8vh, 96px) - 150px); max-height: none; align-content: start; }
.gl-shell .tips-list { display: grid; gap: var(--sp-2); }
.gl-shell .tip-row { padding: var(--sp-2) var(--sp-3); border-left: 3px solid var(--c-accent); background: color-mix(in srgb, var(--c-bg-1) 80%, transparent); }
.gl-shell .tip-row.unseen { opacity: .55; border-left-color: var(--c-line); }
.gl-shell .tip-row .k { display: inline-flex; align-items: center; border: 1px solid currentColor; border-bottom-width: 2px; border-radius: 3px; padding: 0 3px; margin-right: 4px; font: 700 .85em var(--font-mono); }
.gl-shell .tip-row .k.pad { border: 0; }
.gl-shell .tip-row .k.pad svg { width: 1.4em; height: 1.4em; }
.gl-shell .sub-title { margin: var(--sp-3) 0 0; font: 700 var(--fs-sm) var(--font-ui); letter-spacing: var(--ls-caps); text-transform: uppercase; color: var(--c-text-dim); }
/* Briefing map at about twice its old size, with the same marks as the pause map (U3-11). */
.gl-shell .still-map svg { max-height: 360px; }
/* Document: one centred column (U3-16). */
.gl-shell .doc-col { justify-items: center; }
.gl-shell .doc-col .readnote { width: min(460px, 100%); }
.gl-shell .rcpt .stamp-row .stamp.small { right: auto; left: 8px; font-size: 13px; color: var(--c-text-dim); }
/* Hover is a fill, focus is the ring (U3-18): a hovered locked card no longer looks chosen. */
.gl-shell .card:hover { border-color: var(--c-line); background: color-mix(in srgb, var(--c-bg-1) 92%, #fff); }
.gl-shell .card[data-lock="locked"]:hover, .gl-shell .card[data-lock="unavailable"]:hover { background: transparent; }
.gl-shell .glyph-pad .icon.face { width: 1.4em; height: 1.4em; }
/* The caught card sits low; the catch replays above it, so the scrim only darkens the card's band (UI-12). */
.gl-shell.in-game[data-screen="caught"] .backdrop { background: linear-gradient(to bottom, transparent 0 45%, var(--c-scrim) 70%); }
`;
