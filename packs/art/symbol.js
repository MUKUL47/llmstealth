/* One generic drawer for every icon. Icons are data (icons/<id>.json); nothing here knows an asset id.
   Works in the browser (window.ArtSymbol) and node (require) so the validator shares the primitive spec.
   Coordinates are tile units, origin at the icon centre, +x is facing. ctx must already be scaled to tile units. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArtSymbol = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NUM = 'number';
  // field -> type; "req" lists required fields. Style fields are shared by all primitives.
  // part: "head" marks prims that turn with the head (opts.headRot) instead of the torso.
  const STYLE = { fill: 'color', stroke: 'color', lw: 'line', a: NUM, glow: 'glow', dash: 'array', part: 'string' };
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
    validateBody(icon, tokens, errs);
    validatePrims(icon.prims, tokens, 'prims', errs);
    for (const [s, prims] of Object.entries(icon.states || {})) validatePrims(prims, tokens, `states.${s}`, errs);
    validateVariants(icon, tokens, errs);
    return errs;
  }

  // Variants are look only: a variant replaces prims and nothing else, so size, body, material and tags (collision,
  // sight, editor palette) are the icon's for every variant. Its drawing must stay inside the footprint the base uses.
  const VARIANT_SLACK = 0.04;
  function overhang(prims, size) {
    let worst = 0;
    for (const p of prims || []) {
      const pts = p.t === 'rect' ? [[p.x, p.y], [p.x + p.w, p.y + p.h]] : p.t === 'circle' || p.t === 'arc' ? [[p.x - p.r, p.y - p.r], [p.x + p.r, p.y + p.r]]
        : p.t === 'line' ? [[p.x1, p.y1], [p.x2, p.y2]] : p.t === 'poly' ? p.pts : [];
      for (const [x, y] of pts) worst = Math.max(worst, Math.abs(x) - size[0] / 2, Math.abs(y) - size[1] / 2);
    }
    return worst;
  }
  function validateVariants(icon, tokens, errs) {
    if (icon.variants === undefined) return;
    if (!Array.isArray(icon.variants) || !icon.variants.length) { errs.push('variants must be a non-empty array'); return; }
    if (!Array.isArray(icon.size)) return;
    const limit = Math.max(VARIANT_SLACK, overhang(icon.prims, icon.size) + 1e-9);
    icon.variants.forEach((v, i) => {
      const at = `variants[${i}]`;
      for (const k of Object.keys(v || {})) if (!['name', 'prims'].includes(k)) errs.push(`${at}: unknown field "${k}" (a variant changes the drawing only; size, body and material stay the icon's)`);
      if (!v || typeof v.name !== 'string' || !v.name) errs.push(`${at}: needs a name`);
      validatePrims(v && v.prims, tokens, at + '.prims', errs);
      if (v && Array.isArray(v.prims) && overhang(v.prims, icon.size) > limit) errs.push(`${at}: drawing leaves the icon footprint ${icon.size.join('x')} (body box must look the same for every variant)`);
    });
  }

  // FNV-1a over the entity id: the same id always gets the same variant, in every language, so maps need no edits.
  function hashId(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function variantCount(icon) { return 1 + ((icon && icon.variants) || []).length; }
  /* 0 = the base prims, k = icon.variants[k-1]. An explicit integer variant wins (wrapped), else the entity id picks. */
  function pickVariant(icon, variant, entityId) {
    const n = variantCount(icon);
    if (n === 1) return 0;
    if (Number.isInteger(variant)) return ((variant % n) + n) % n;
    return entityId === undefined || entityId === null ? 0 : hashId(String(entityId)) % n;
  }
  function variantPrims(icon, k) { return k ? icon.variants[k - 1].prims : icon.prims; }

  // body = what the engine collides and casts sight against. Box is (base or size) minus the prop inset per side;
  // base exists only where the drawn icon includes a non-blocking part (the desk's chair overhang).
  const BODY_CATS = ['prop', 'device', 'item'];
  function validateBody(icon, tokens, errs) {
    const b = icon.body, tags = Array.isArray(icon.tags) ? icon.tags : [];
    if (!BODY_CATS.includes(icon.category)) { if (b) errs.push(`body is only for ${BODY_CATS.join(', ')}`); return; }
    if (!b || typeof b.solid !== 'boolean' || typeof b.blocksSight !== 'boolean') { errs.push('body needs boolean solid and blocksSight'); return; }
    for (const k of Object.keys(b)) if (!['solid', 'blocksSight', 'base', 'box'].includes(k)) errs.push(`body: unknown field "${k}"`);
    if (b.blocksSight && !b.solid) errs.push('body: blocksSight needs solid');
    const want = b.blocksSight ? 'blocks-sight' : b.solid ? 'low' : 'flat';
    if (['blocks-sight', 'low', 'flat'].some(t => (t === want) !== tags.includes(t))) errs.push(`tags must include "${want}" and not the other height tags`);
    if (!b.solid) { if (b.box || b.base) errs.push('body: non-solid icons have no box or base'); return; }
    const from = b.base || icon.size, inset = tokens.scale.prop.inset;
    if (!Array.isArray(b.box) || b.box.length !== 2 || !Array.isArray(from)) { errs.push('body.box must be [w,h]'); return; }
    for (let i = 0; i < 2; i++) if (Math.abs(b.box[i] - (from[i] - 2 * inset)) > 0.001) errs.push(`body.box[${i}] must be ${b.base ? 'base' : 'size'} - 2 x scale.prop.inset = ${+(from[i] - 2 * inset).toFixed(3)}`);
    if (b.base && (b.base[0] > icon.size[0] + 1e-9 || b.base[1] > icon.size[1] + 1e-9)) errs.push('body.base must fit inside size');
  }

  function validateStates(states, tokens) {
    const errs = [];
    for (const [name, st] of Object.entries(states)) {
      if (st.role && !(st.role in tokens.colors)) errs.push(`states.${name}.role "${st.role}" not in tokens.colors`);
      if (st.overlay) validatePrims(st.overlay, tokens, `states.${name}.overlay`, errs);
      if (st.lw && !(st.lw in tokens.lines)) errs.push(`states.${name}.lw "${st.lw}" not in tokens.lines`);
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

  // Glow as two wide translucent strokes of the current path, not shadowBlur: a per-frame Gaussian blur on every glowing
  // character and item made the game GPU-bound at 1440p (critic round 3 A3-18). Text keeps shadowBlur (few, small).
  function setGlow(ctx, pack, level, col, env, kind) {
    const b = level && !env.noGlow ? glowBlur(ctx, pack.tokens, level) : 0;
    if (b < 0.5) { ctx.shadowBlur = 0; return; }
    if (kind === 'text') { ctx.shadowColor = col; ctx.shadowBlur = b; return; }
    const m = ctx.getTransform(), unit = Math.hypot(m.a, m.b) || 1, w = kind === 'fill' ? 0 : ctx.lineWidth, bt = b / unit;
    ctx.save();
    ctx.strokeStyle = col; ctx.setLineDash([]); ctx.lineJoin = 'round';
    ctx.globalAlpha *= 0.12; ctx.lineWidth = w + 2 * bt; ctx.stroke();
    ctx.globalAlpha *= 1.6; ctx.lineWidth = w + bt; ctx.stroke();
    ctx.restore();
    ctx.shadowBlur = 0;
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
      if (p.part === 'head' && env.headTurn) ctx.rotate(env.headTurn);
      ctx.globalAlpha *= p.a === undefined ? 1 : p.a;
      if (p.t === 'text') {
        const col = color(pack, p.fill, env);
        ctx.font = pack.tokens.font.replace('{size}', p.size);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        setGlow(ctx, pack, p.glow, col, env, 'text');
        ctx.fillStyle = col; ctx.fillText(p.text, p.x, p.y);
        ctx.restore(); continue;
      }
      path(ctx, p);
      const dash = p.dash || env.dash;
      // Outline states (a crouched player in the dark, a ghost): no fills, a filled-only prim keeps its edge in its colour.
      if (env.outline && p.fill) {
        if (!p.stroke) {
          ctx.lineWidth = pack.tokens.lines[env.lw || 'hair']; ctx.strokeStyle = color(pack, p.fill, env); ctx.setLineDash(dash || []); ctx.stroke();
        }
      } else if (p.fill) {
        const col = color(pack, p.fill, env);
        ctx.fillStyle = col;
        if (!p.stroke) setGlow(ctx, pack, p.glow, col, env, 'fill');
        ctx.fill(); ctx.shadowBlur = 0;
      }
      if (p.stroke) {
        const col = color(pack, p.stroke, env), lw = env.lw && (p.lw === 'char' || p.lw === 'normal' || p.lw === undefined) ? env.lw : p.lw === undefined ? 'thin' : p.lw;
        ctx.lineWidth = typeof lw === NUM ? lw : pack.tokens.lines[lw];
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = col; ctx.setLineDash(dash || []);
        setGlow(ctx, pack, p.glow, col, env);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* opts: x, y (tile units), rot (radians, the torso), headRot (radians, the head; defaults to rot), state ("open" for icon states or a character state from states.json),
     role (colour token override), disguiseAs (role token, used by the "disguised" state), alpha,
     variant (integer, the map entity's optional pick), entityId (map entity id: hashed when variant is absent). */
  function drawIcon(ctx, icon, pack, opts) {
    opts = opts || {};
    const st = (pack.states && pack.states[opts.state]) || {};
    // st.shape: the icon state whose shape this style uses (hiddenCrouch draws the crouch shape); st.lw thins the body line.
    const env = {
      trueRole: icon.role, role: st.role || (opts.state === 'disguised' && opts.disguiseAs) || opts.role || icon.role,
      dash: st.dash, noGlow: !!st.noGlow, outline: !!st.outline, lw: st.lw,
      headTurn: opts.headRot === undefined ? 0 : opts.headRot - (opts.rot || 0)
    };
    ctx.save();
    ctx.translate(opts.x || 0, opts.y || 0);
    ctx.globalAlpha *= (opts.alpha === undefined ? 1 : opts.alpha) * (st.alpha === undefined ? 1 : st.alpha);
    ctx.save();
    ctx.rotate(opts.rot || 0);
    const shaped = icon.states && (icon.states[opts.state] || (st.shape && icon.states[st.shape]));
    drawPrims(ctx, pack, shaped || variantPrims(icon, pickVariant(icon, opts.variant, opts.entityId)), env);
    ctx.restore();
    // overlays (?, !, rings) stay upright whatever the facing is
    if (st.overlay) drawPrims(ctx, pack, st.overlay, Object.assign({}, env, { dash: null }));
    ctx.restore();
  }

  // Cone profile from tokens.cone: 0 at the observer, up to 1 by fadeIn, flat, then eased down to 0 at range (u = distance / range).
  function coneRadial(C, u) {
    const ease = x => x * x * (3 - 2 * x);
    if (u <= 0 || u >= 1) return 0;
    if (u < C.fadeIn) return ease(u / C.fadeIn);
    if (u > C.fadeStart) return ease((1 - u) / (1 - C.fadeStart));
    return 1;
  }
  // across the cone: 1 in the middle, eased to 0 at the half angle over edgeSoftDeg (a = |angle from facing|)
  function coneAngular(C, a, half) {
    const soft = Math.min(half, C.edgeSoftDeg * Math.PI / 180), x = (half - a) / soft;
    return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  }
  /* Soft vision cone with no edge on any side: radial profile times angular profile, no outline, no glow.
     Unclipped, for previews; the feel mock shows the wall-clipped version with the same profiles. */
  function drawCone(ctx, pack, o) {
    const T = pack.tokens, C = T.cone, col = T.colors[o.color || 'cone.guard'], n = C.stops, rgb = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16)).join(',');
    const m = ctx.getTransform(), S = Math.min(512, Math.ceil(2 * o.range * Math.hypot(m.a, m.b))), k = S / (2 * o.range);
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S });
    const c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, S / 2, S / 2);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, o.range);
    for (let i = 0; i <= n; i++) g.addColorStop(i / n, `rgba(${rgb},${coneRadial(C, i / n)})`);
    c.fillStyle = g; c.fillRect(-o.range, -o.range, 2 * o.range, 2 * o.range);
    // conic gradient as an alpha mask gives the angular fade; it starts at -half and covers 2 x half
    const q = c.createConicGradient(-o.half, 0, 0), span = 2 * o.half / (2 * Math.PI);
    for (let i = 0; i <= n; i++) { const a = -o.half + 2 * o.half * i / n; q.addColorStop(span * i / n, `rgba(0,0,0,${coneAngular(C, Math.abs(a), o.half)})`); }
    q.addColorStop(Math.min(1, span + 1e-4), 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = q; c.fillRect(-o.range, -o.range, 2 * o.range, 2 * o.range);
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0);
    ctx.globalAlpha *= T.light.cone * (o.strength === undefined ? 1 : o.strength);
    ctx.drawImage(cv, -o.range, -o.range, 2 * o.range, 2 * o.range); ctx.restore();
  }

  return { PRIMS, CATEGORIES, validateIcon, validateStates, drawIcon, drawCone, coneRadial, coneAngular, glowBlur, hashId, pickVariant, variantCount };
});
