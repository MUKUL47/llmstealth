/* One generic drawer for every icon. Icons are data (icons/<id>.json); nothing here knows an asset id.
   Works in the browser (window.ArtSymbol) and node (require) so the validator shares the primitive spec.
   Coordinates are tile units, origin at the icon centre, +x is facing. ctx must already be scaled to tile units. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArtSymbol = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NUM = 'number';
  // field -> type; "req" lists required fields. Style fields are shared by all primitives.
  const STYLE = { fill: 'color', stroke: 'color', lw: 'line', a: NUM, glow: 'glow', dash: 'array' };
  const PRIMS = {
    rect:   { req: ['x', 'y', 'w', 'h'], f: { x: NUM, y: NUM, w: NUM, h: NUM, r: NUM } },
    circle: { req: ['x', 'y', 'r'], f: { x: NUM, y: NUM, r: NUM } },
    line:   { req: ['x1', 'y1', 'x2', 'y2'], f: { x1: NUM, y1: NUM, x2: NUM, y2: NUM } },
    arc:    { req: ['x', 'y', 'r', 'a0', 'a1'], f: { x: NUM, y: NUM, r: NUM, a0: NUM, a1: NUM } },
    poly:   { req: ['pts'], f: { pts: 'array', closed: 'boolean' } },
    text:   { req: ['text', 'x', 'y', 'size'], f: { text: 'string', x: NUM, y: NUM, size: NUM } }
  };
  const VARS = ['$role', '$true']; // $role = displayed role colour (changes when disguised), $true = the icon's own role
  const CATEGORIES = ['structure', 'prop', 'device', 'item', 'character'];

  function validatePrims(prims, tokens, where, errs) {
    if (!Array.isArray(prims)) { errs.push(`${where}: prims must be an array`); return; }
    prims.forEach((p, i) => {
      const at = `${where}[${i}]`, spec = p && PRIMS[p.t];
      if (!spec) { errs.push(`${at}: unknown primitive "${p && p.t}"`); return; }
      const fields = Object.assign({ t: 'string' }, spec.f, STYLE);
      for (const k of spec.req) if (!(k in p)) errs.push(`${at}: ${p.t} needs "${k}"`);
      for (const [k, v] of Object.entries(p)) {
        const ty = fields[k];
        if (!ty) { errs.push(`${at}: unknown field "${k}"`); continue; }
        if (ty === 'color') { if (!VARS.includes(v) && !(v in tokens.colors)) errs.push(`${at}: colour "${v}" not in tokens.colors (no hex in icons)`); }
        else if (ty === 'line') { if (typeof v !== NUM && !(v in tokens.lines)) errs.push(`${at}: line width "${v}" not in tokens.lines`); }
        else if (ty === 'glow') { if (!(v in tokens.glow.levels)) errs.push(`${at}: glow level "${v}" not in tokens.glow.levels`); }
        else if (ty === 'array') { if (!Array.isArray(v)) errs.push(`${at}: "${k}" must be an array`); }
        else if (typeof v !== ty) errs.push(`${at}: "${k}" must be ${ty}`);
      }
      if (!p.fill && !p.stroke && p.t !== 'text') errs.push(`${at}: needs fill or stroke`);
      if (p.t === 'text' && !p.fill) errs.push(`${at}: text needs fill`);
    });
  }

  function validateIcon(icon, tokens) {
    const errs = [], id = icon && icon.id;
    if (!id || !/^[a-z][a-z0-9]*(\.[a-z0-9_]+)+$/.test(id)) errs.push(`bad id "${id}" (want category.name style, lowercase)`);
    if (!icon.label) errs.push('missing label');
    if (!CATEGORIES.includes(icon.category)) errs.push(`category must be one of ${CATEGORIES.join(', ')}`);
    if (!Array.isArray(icon.tags)) errs.push('tags must be an array');
    if (!Array.isArray(icon.size) || icon.size.length !== 2) errs.push('size must be [w,h] in tiles');
    if (icon.role && !(icon.role in tokens.colors)) errs.push(`role "${icon.role}" not in tokens.colors`);
    if (icon.category === 'character' && !icon.role) errs.push('characters need a role');
    validatePrims(icon.prims, tokens, 'prims', errs);
    for (const [s, prims] of Object.entries(icon.states || {})) validatePrims(prims, tokens, `states.${s}`, errs);
    return errs;
  }

  function validateStates(states, tokens) {
    const errs = [];
    for (const [name, st] of Object.entries(states)) {
      if (st.role && !(st.role in tokens.colors)) errs.push(`states.${name}.role "${st.role}" not in tokens.colors`);
      if (st.overlay) validatePrims(st.overlay, tokens, `states.${name}.overlay`, errs);
    }
    return errs;
  }

  function color(pack, name, env) {
    if (name === '$role') return pack.tokens.colors[env.role];
    if (name === '$true') return pack.tokens.colors[env.trueRole];
    return pack.tokens.colors[name] || '#ff00ff'; // loud fallback: an unknown token is visible, not silent
  }

  // shadowBlur ignores the canvas transform, so convert tile units to device pixels.
  function glowBlur(ctx, tokens, level) {
    const g = tokens.glow, px = Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
    return (g.maxBlur * g.global * (g.levels[level] || 0)) * px;
  }

  function setGlow(ctx, pack, level, col, env) {
    const b = level && !env.noGlow ? glowBlur(ctx, pack.tokens, level) : 0;
    ctx.shadowColor = col; ctx.shadowBlur = b < 0.5 ? 0 : b;
  }

  function path(ctx, p) {
    ctx.beginPath();
    if (p.t === 'rect') {
      if (p.r && ctx.roundRect) ctx.roundRect(p.x, p.y, p.w, p.h, p.r); else ctx.rect(p.x, p.y, p.w, p.h);
    } else if (p.t === 'circle') ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    else if (p.t === 'line') { ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); }
    else if (p.t === 'arc') ctx.arc(p.x, p.y, p.r, p.a0 * Math.PI / 180, p.a1 * Math.PI / 180);
    else if (p.t === 'poly') { p.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); if (p.closed !== false) ctx.closePath(); }
  }

  function drawPrims(ctx, pack, prims, env) {
    for (const p of prims) {
      ctx.save();
      ctx.globalAlpha *= p.a === undefined ? 1 : p.a;
      if (p.t === 'text') {
        const col = color(pack, p.fill, env);
        ctx.font = pack.tokens.font.replace('{size}', p.size);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        setGlow(ctx, pack, p.glow, col, env);
        ctx.fillStyle = col; ctx.fillText(p.text, p.x, p.y);
        ctx.restore(); continue;
      }
      path(ctx, p);
      const dash = p.dash || env.dash;
      if (p.fill) {
        const col = color(pack, p.fill, env);
        ctx.fillStyle = col;
        if (!p.stroke) setGlow(ctx, pack, p.glow, col, env);
        ctx.fill(); ctx.shadowBlur = 0;
      }
      if (p.stroke) {
        const col = color(pack, p.stroke, env), lw = p.lw === undefined ? 'thin' : p.lw;
        ctx.lineWidth = typeof lw === NUM ? lw : pack.tokens.lines[lw];
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = col; ctx.setLineDash(dash || []);
        setGlow(ctx, pack, p.glow, col, env);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* opts: x, y (tile units), rot (radians), state ("open" for icon variants or a character state from states.json),
     role (colour token override), disguiseAs (role token, used by the "disguised" state), alpha. */
  function drawIcon(ctx, icon, pack, opts) {
    opts = opts || {};
    const st = (pack.states && pack.states[opts.state]) || {};
    const env = {
      trueRole: icon.role, role: st.role || (opts.state === 'disguised' && opts.disguiseAs) || opts.role || icon.role,
      dash: st.dash, noGlow: !!st.noGlow
    };
    ctx.save();
    ctx.translate(opts.x || 0, opts.y || 0);
    ctx.globalAlpha *= (opts.alpha === undefined ? 1 : opts.alpha) * (st.alpha === undefined ? 1 : st.alpha);
    ctx.save();
    ctx.rotate(opts.rot || 0);
    const variant = icon.states && icon.states[opts.state];
    drawPrims(ctx, pack, variant || icon.prims, env);
    ctx.restore();
    // overlays (?, !, rings) stay upright whatever the facing is
    if (st.overlay) drawPrims(ctx, pack, st.overlay, Object.assign({}, env, { dash: null }));
    ctx.restore();
  }

  // Vision cone: fill only, fading toward the far end. No outline and no glow, by design (cones read as light, not as lines).
  function drawCone(ctx, pack, o) {
    const T = pack.tokens, col = T.colors[o.color || 'cone.guard'];
    const g = ctx.createRadialGradient(o.x, o.y, 0.2, o.x, o.y, o.range);
    g.addColorStop(0, col + 'cc'); g.addColorStop(1, col + '00');
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0); ctx.translate(-o.x, -o.y);
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.arc(o.x, o.y, o.range, -o.half, o.half); ctx.closePath();
    ctx.globalAlpha = T.light.cone * (o.strength === undefined ? 1 : o.strength) / 0.8;
    ctx.fillStyle = g; ctx.fill(); ctx.restore();
  }

  return { PRIMS, CATEGORIES, validateIcon, validateStates, drawIcon, drawCone, glowBlur };
});
