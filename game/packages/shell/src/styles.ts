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
.gl-shell .screen.center { place-items: center; align-content: center; }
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
.gl-shell .btn:hover { background: color-mix(in srgb, var(--c-bg-2) 70%, var(--c-accent)); }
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
.gl-shell .card:focus, .gl-shell .card:hover { border-color: var(--c-accent); background: color-mix(in srgb, var(--c-bg-1) 85%, var(--c-accent)); }
.gl-shell .card-top { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-2); }
.gl-shell .card-id { font: var(--fw-bold) var(--fs-sm) var(--font-mono); color: var(--c-text-dim); text-transform: uppercase; }
.gl-shell .card h3 { margin: 0; font-size: var(--fs-lg); }
.gl-shell .card .loc { color: var(--c-text-dim); font-size: var(--fs-sm); }
.gl-shell .goals { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: var(--fs-sm); }
.gl-shell .goals li { display: flex; gap: var(--sp-2); align-items: center; color: var(--c-text-dim); }
.gl-shell .goals li.on { color: var(--c-text); }
.gl-shell .goals .icon { width: 1.1em; height: 1.1em; }
.gl-shell .goals li.on .icon { color: var(--c-star); fill: var(--c-star); }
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
.gl-shell .glyph .face { width: 20px; height: 20px; }
.gl-shell .glyph .face circle { fill: none; stroke: var(--c-text-dim); stroke-width: 1.5; }
.gl-shell .glyph .face circle.on { fill: var(--c-text); stroke: var(--c-text); }
.gl-shell[data-input="kbd"] .hint-pad, .gl-shell[data-input="pad"] .hint-kbd { display: none; }
.gl-shell .hints { display: flex; gap: var(--sp-5); flex-wrap: wrap; color: var(--c-text-dim); font-size: var(--fs-sm); }
.gl-shell .hints > span { display: inline-flex; align-items: center; gap: var(--sp-2); }

/* credits, toast */
.gl-shell .credits { width: min(620px, 100%); display: grid; gap: var(--sp-4); }
.gl-shell .credits dl { margin: 0; display: grid; grid-template-columns: max-content 1fr; gap: var(--sp-2) var(--sp-5); }
.gl-shell .credits dt { color: var(--c-text-dim); font-size: var(--fs-sm); text-transform: uppercase; letter-spacing: var(--ls-caps); font-weight: var(--fw-bold); padding-top: 2px; }
.gl-shell .credits dd { margin: 0; }
.gl-shell .toast { position: fixed; right: var(--sp-5); bottom: var(--sp-5); z-index: 3; display: flex; align-items: center; gap: var(--sp-3); max-width: 420px;
  padding: var(--sp-3) var(--sp-4); background: var(--c-bg-1); border: var(--bw) solid var(--c-line); border-left: 4px solid var(--c-accent); border-radius: var(--r-sm); }
.gl-shell .toast.warn { border-left-color: var(--c-warn); } .gl-shell .toast.warn .icon { color: var(--c-warn); }
.gl-shell .toast.ok { border-left-color: var(--c-ok); } .gl-shell .toast.ok .icon { color: var(--c-ok); }

@media (max-width: 760px) {
  .gl-shell .title, .gl-shell .ls { grid-template-columns: 1fr; }
  .gl-shell .title .art { display: none; }
  .gl-shell .opt { grid-template-columns: 1fr; }
  .gl-shell .screen { padding: var(--sp-5) var(--sp-4); }
}
.gl-shell[data-reduced-motion] *, .gl-shell[data-reduced-motion] *::before, .gl-shell[data-reduced-motion] *::after { transition: none !important; animation: none !important; }
@media (prefers-reduced-motion: reduce) { .gl-shell *, .gl-shell *::before, .gl-shell *::after { transition: none !important; animation: none !important; } }
`;
