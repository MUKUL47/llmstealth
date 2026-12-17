// Walk mode for a scene: the thief walked around a full level with the game's iso camera following. A look and
// feel test only: no detection, no alarms; guards keep their baked patrol.
//   Gaits, speeds, turn rates and eases come from the manifest (character locomotion, clip speeds).
//   Collision: a circle against the physics sidecars' boxes (out/<asset>.physics.json), sliding along walls.
//   The cut-away follows the room the player stands in (scene player setFocus).

import { BODY_LIFT, roleMaterial } from './scene-player.js';

const RADIUS = 0.28;
// A shape blocks the body when it spans the band a person walks through: floors and skirting sit below it,
// door headers and ceiling lamps above it.
const BLOCK_TOP = 0.25, BLOCK_BOTTOM = 1.2;
const USE_REACH = 1.4;
const CAMERA_SMOOTH = 0.22, LOOK_AHEAD_S = 0.45, LOOK_AHEAD_MAX = 1.6, LOOK_AHEAD_SMOOTH = 0.5;
const ZOOM_MIN = 1, ZOOM_MAX = 2.6;

const forge = (o) => o?.userData?.forge ?? {};
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Critically damped spring toward a target (Game Programming Gems 4, 1.10, the form Unity's SmoothDamp uses).
function smoothDamp(cur, target, vel, smooth, dt) {
  const omega = 2 / smooth, x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * exp;
  return target + (change + temp) * exp;
}

export async function startWalk(THREE, { sv, canvas, out, assets, character, loadPlayer, onExit }) {
  const root = sv.object;
  const loco = character.locomotion ?? {};
  const turnRelaxed = THREE.MathUtils.degToRad(loco.turnRate?.relaxed ?? 120);
  const turnAlerted = THREE.MathUtils.degToRad(loco.turnRate?.alerted ?? 180);
  const accelTime = loco.accel ?? 0.4, decelTime = loco.decel ?? 0.45;
  const stepTurnAbove = THREE.MathUtils.degToRad(loco.stepTurnAboveDeg ?? 45);
  const assetById = new Map(assets.map((a) => [a.id, a]));

  // The baked player stays in the loop but out of sight; the walked one replaces it.
  let baked = null;
  root.traverse((o) => { if (!baked && forge(o).role === 'player' && forge(o).character) baked = o; });
  const bakedVisible = baked?.visible;
  if (baked) baked.visible = false;
  const spawnNode = baked && root.getObjectByName(`${forge(baked).instance}-root`);
  root.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  let yaw = 0;
  if (spawnNode) {
    spawnNode.getWorldPosition(pos);
    const e = spawnNode.matrixWorld.elements;
    yaw = Math.atan2(e[8], e[10]);
  }
  pos.y = 0;

  const char = await loadPlayer();
  const clipInfo = new Map(char.clips.map((c) => [c.name, c]));
  const has = (n) => clipInfo.has(n);
  const speedOf = (n) => clipInfo.get(n)?.speed ?? 0;
  char.object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // The look the scene gives its characters: a lift off dark floors, a role-colour hull and the x-ray rim.
  const outline = forge(baked).outline?.color;
  if (outline) {
    for (const m of char.view.meshes) {
      for (const mat of [m.material].flat()) if (mat.emissive) mat.emissive.copy(mat.color).multiplyScalar(BODY_LIFT);
      for (const [kind, order] of [['hull', 2], ['rim', 1]]) {
        const extra = new THREE.SkinnedMesh(m.geometry, roleMaterial(THREE, outline, kind));
        extra.bind(m.skeleton, m.bindMatrix);
        extra.frustumCulled = false;
        extra.renderOrder = order;
        m.parent.add(extra);
      }
      m.renderOrder = 2;
    }
  }
  root.add(char.object);

  // Gaits: the game's gait table (locomotion.gaits, player.*) gives speed, clip, playback rate and turn rate.
  // A forge proposal (locomotion.proposed) wins over it: the game walk is a 2.81 m/s jog that reads like the run, so
  // walk mode plays the 2.0 m/s walk_player until the owner sets the game's walk speed.
  // C steps the posture stand -> sneak -> crouch; Shift runs from any posture.
  const table = loco.gaits ?? {};
  const proposed = loco.proposed ?? {};
  const gameWalkNote = ` (proposed walk; game walk ${table['player.walk']?.speed?.toFixed(2) ?? '?'} m/s on ${table['player.walk']?.clip ?? '?'})`;
  const gaitOf = (key, clip) => {
    const p = proposed[`player.${key}`];
    if (p && has(p.clip)) return { key, ...p, proposed: true, turnRate: THREE.MathUtils.degToRad(p.turnRate ?? 120) };
    const g = table[`player.${key}`];
    if (g && has(g.clip)) return { key, ...g, turnRate: THREE.MathUtils.degToRad(g.turnRate ?? 120) };
    return { key, clip, speed: speedOf(clip), rate: 1, turnRate: key === 'run' ? turnAlerted : turnRelaxed };
  };
  const gaits = {
    walk: gaitOf('walk', 'walk'),
    run: gaitOf('run', has('run') ? 'run' : 'jog'),
    sneak: gaitOf('sneak', has('sneak_fast') ? 'sneak_fast' : 'sneak'),
    crouch: gaitOf('crouch', has('crouch_walk') ? 'crouch_walk' : 'sneak'),
  };
  const postures = { stand: { gait: gaits.walk, idle: 'idle' }, sneak: { gait: gaits.sneak, idle: 'idle' }, crouch: { gait: gaits.crouch, idle: has('crouch_idle') ? 'crouch_idle' : 'idle' } };
  const postureCycle = ['stand', 'sneak', 'crouch'];
  const turnClips = loco.turnClips ?? {};
  const stops = loco.stops ?? {};

  // Collision: boxes from each placed asset's physics sidecar, in world space on the floor plane.
  const instances = [];
  root.traverse((o) => { const f = forge(o); if (f.id && f.instance) instances.push(o); });
  const ids = [...new Set(instances.map((o) => forge(o).id))];
  const physics = new Map();
  await Promise.all(ids.map(async (id) => {
    const res = await fetch(`${out}${id}.physics.json`).catch(() => null);
    if (res?.ok) physics.set(id, await res.json());
  }));
  const shapes = [];
  for (const inst of instances) {
    const f = forge(inst);
    for (const s of physics.get(f.id)?.shapes ?? []) {
      if (s.shape !== 'box' && s.shape !== 'cylinder') continue;
      const node = s.node === 'root' ? inst : root.getObjectByName(`${f.instance}-${s.node}`);
      if (!node) continue;
      const size = s.shape === 'box' ? s.size : [s.radius * 2, s.height, s.radius * 2];
      const local = new THREE.Matrix4().compose(new THREE.Vector3(...s.translation), new THREE.Quaternion(...s.rotation), new THREE.Vector3(1, 1, 1));
      shapes.push({ node, local, size, dynamic: false, box: null, instance: f.instance });
    }
  }
  const m4 = new THREE.Matrix4(), corner = new THREE.Vector3();
  function floorBox(sh) {
    m4.multiplyMatrices(sh.node.matrixWorld, sh.local);
    const e = m4.elements;
    // Box axes on the floor from the local x axis; extents and height from the eight corners.
    let ux = e[0], uz = e[2];
    const l = Math.hypot(ux, uz) || 1;
    ux /= l; uz /= l;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < 8; k++) {
      corner.set((k & 1 ? 0.5 : -0.5) * sh.size[0], (k & 2 ? 0.5 : -0.5) * sh.size[1], (k & 4 ? 0.5 : -0.5) * sh.size[2]).applyMatrix4(m4);
      const u = corner.x * ux + corner.z * uz, v = -corner.x * uz + corner.z * ux;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u);
      minV = Math.min(minV, v); maxV = Math.max(maxV, v);
      minY = Math.min(minY, corner.y); maxY = Math.max(maxY, corner.y);
    }
    const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
    return {
      cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux, uz,
      hu: (maxU - minU) / 2, hv: (maxV - minV) / 2,
      blocks: maxY > BLOCK_TOP && minY < BLOCK_BOTTOM,
    };
  }

  // Pushes the circle at (x, z) out of every blocking box; a few passes settle corners.
  function resolve(p) {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const sh of shapes) {
        const b = sh.box;
        if (!b.blocks) continue;
        const dx = p.x - b.cx, dz = p.z - b.cz;
        if (Math.abs(dx) > b.hu + b.hv + RADIUS && Math.abs(dz) > b.hu + b.hv + RADIUS) continue;
        const u = dx * b.ux + dz * b.uz, v = -dx * b.uz + dz * b.ux;
        const qu = Math.max(-b.hu, Math.min(b.hu, u)), qv = Math.max(-b.hv, Math.min(b.hv, v));
        let nu = u - qu, nv = v - qv;
        let d = Math.hypot(nu, nv), push;
        if (d > 1e-6) {
          if (d >= RADIUS) continue;
          push = RADIUS - d;
          nu /= d; nv /= d;
        } else {
          // Centre inside the box: out through the nearest face.
          const pu = b.hu - Math.abs(u), pv = b.hv - Math.abs(v);
          if (pu < pv) { nu = Math.sign(u) || 1; nv = 0; push = pu + RADIUS; } else { nu = 0; nv = Math.sign(v) || 1; push = pv + RADIUS; }
        }
        p.x += (nu * b.ux - nv * b.uz) * push;
        p.z += (nu * b.uz + nv * b.ux) * push;
        moved = true;
      }
      if (!moved) break;
    }
  }

  // Interactables: doors (anything with an open state and a door, gate, shutter or exit tag) and hiding spots.
  const things = [];
  for (const inst of instances) {
    const f = forge(inst), a = assetById.get(f.id);
    if (!a?.states?.open) continue;
    const kind = a.tags.includes('hide') ? 'hide' : (a.tags.some((t) => ['door', 'gate', 'exit'].includes(t)) || a.class === 'structure') ? 'door' : null;
    if (!kind) continue;
    const pivots = {};
    for (const name of Object.keys(a.states.open)) {
      const n = root.getObjectByName(`${f.instance}-${name}`);
      if (n) pivots[name] = n;
    }
    const sockets = [];
    for (const s of ['use', 'use_back', 'hide']) { const n = root.getObjectByName(`${f.instance}-socket_${s}`); if (n) sockets.push({ name: s, node: n }); }
    things.push({ inst, id: f.id, instance: f.instance, kind, asset: a, pivots, sockets, state: f.state ?? a.state ?? 'closed', tween: null, label: a.label ?? f.id });
  }
  // Only parts that interactions move are re-measured each frame; cut nodes are pivots too but never move here.
  const movers = new Set(things.flatMap((t) => Object.values(t.pivots)));
  for (const sh of shapes) {
    for (let p = sh.node; p && p !== root; p = p.parent) if (movers.has(p)) { sh.dynamic = true; break; }
    sh.box = floorBox(sh);
  }
  resolve(pos);
  const isOpen = (t) => t.state === 'open' || t.state === 'propped' || t.state === 'unlocked';
  function setThing(t, state, seconds = t.id === 'door.vault' ? 1.4 : 0.45) {
    const target = t.asset.states[state];
    if (!target) return;
    t.state = state;
    t.tween = { t: 0, seconds, from: {}, to: target };
    for (const [n, o] of Object.entries(t.pivots)) t.tween.from[n] = { p: o.position.clone(), q: o.quaternion.clone() };
  }
  const tp = new THREE.Vector3(), tq = new THREE.Quaternion();
  function stepThings(dt) {
    for (const t of things) {
      if (!t.tween) continue;
      const w = t.tween;
      w.t = Math.min(1, w.t + dt / w.seconds);
      const k = w.t * w.t * (3 - 2 * w.t);
      for (const [n, o] of Object.entries(t.pivots)) {
        const to = w.to[n];
        if (!to) continue;
        o.position.lerpVectors(w.from[n].p, tp.fromArray(to.translation), k);
        o.quaternion.slerpQuaternions(w.from[n].q, tq.fromArray(to.rotation), k);
      }
      if (w.t >= 1) t.tween = null;
    }
  }
  const sockPos = new THREE.Vector3();
  function nearest() {
    let best = null, bestD = USE_REACH;
    for (const t of things) {
      const pts = t.sockets.length ? t.sockets.map((s) => s.node) : [t.inst];
      for (const n of pts) {
        n.getWorldPosition(sockPos);
        const d = Math.hypot(sockPos.x - pos.x, sockPos.z - pos.z);
        if (d < bestD) { bestD = d; best = t; }
      }
    }
    return best;
  }

  // Camera: the scene's game camera angle and size, moved to follow; zoom narrows the ortho view.
  const gameCam = sv.cameras[sv.extras.defaultCamera ?? 'game'] ?? Object.values(sv.cameras)[0];
  gameCam.updateWorldMatrix(true, false);
  const cam = gameCam.clone();
  const camPos = new THREE.Vector3(), camQuat = new THREE.Quaternion();
  gameCam.matrixWorld.decompose(camPos, camQuat, new THREE.Vector3());
  cam.position.copy(camPos);
  cam.quaternion.copy(camQuat);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camQuat);
  const groundHit = camPos.clone().addScaledVector(fwd, -camPos.y / fwd.y);
  const offset = camPos.clone().sub(groundHit);
  const flat = new THREE.Vector2(fwd.x, fwd.z).normalize();
  const halfH = cam.isOrthographicCamera ? (cam.top - cam.bottom) / 2 : 0;

  const follow = { x: pos.x, z: pos.z, vx: { v: 0 }, vz: { v: 0 }, ax: 0, az: 0, avx: { v: 0 }, avz: { v: 0 } };
  const zoom = { now: 1, want: 1 };

  // Input: listeners on window in the capture phase, so the viewer's own orbit drag and wheel zoom never see them.
  const keys = new Set();
  let moveTo = null, useQueued = false, postureQueued = false;
  const typing = (e) => /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName ?? '');
  const onKeyDown = (e) => {
    if (typing(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { e.preventDefault(); onExit?.(); return; }
    if (k === 'c' && !e.repeat) postureQueued = true;
    if (k === 'e' && !e.repeat) useQueued = true;
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { moveTo = null; e.preventDefault(); }
    keys.add(k);
    if (e.shiftKey) keys.add('shift');
  };
  const onKeyUp = (e) => { keys.delete(e.key.toLowerCase()); if (!e.shiftKey) keys.delete('shift'); };
  const onBlur = () => keys.clear();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const onPointer = (e) => {
    if (e.target !== canvas) return;
    e.stopPropagation();
    if (e.type !== 'pointerdown' || e.button !== 0) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    if (ray.ray.intersectPlane(floorPlane, hit)) moveTo = { x: hit.x, z: hit.z, stuck: 0 };
  };
  const onWheel = (e) => {
    if (e.target !== canvas) return;
    e.stopPropagation();
    e.preventDefault();
    zoom.want = THREE.MathUtils.clamp(zoom.want * Math.exp(-e.deltaY * 0.0015), ZOOM_MIN, ZOOM_MAX);
  };
  addEventListener('keydown', onKeyDown, true);
  addEventListener('keyup', onKeyUp, true);
  addEventListener('blur', onBlur);
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'dblclick']) addEventListener(t, onPointer, true);
  addEventListener('wheel', onWheel, { capture: true, passive: false });

  // HUD: one line under the toggle bar, clear of the FPS counter; the viewer's hint gives way while walking.
  const hud = document.createElement('div');
  hud.style.cssText = 'position:absolute;left:12px;top:52px;color:#d5dae2;font:12px ui-monospace,monospace;pointer-events:none;background:rgba(15,18,24,.72);padding:4px 8px;border-radius:4px;white-space:nowrap';
  canvas.parentElement.append(hud);
  const hint = document.getElementById('hint');
  const hintDisplay = hint?.style.display;
  if (hint) hint.style.display = 'none';

  const rooms = sv.rooms ?? [];
  const focusBefore = sv.state.focus;
  const roomAt = (x, z) => rooms.find((r) => r.rects.some((q) => x >= q.x && x <= q.x + q.w && z >= q.z && z <= q.z + q.d));
  let room = roomAt(pos.x, pos.z) ?? null;
  if (room) sv.setFocus(room.id);

  const st = {
    pos, get yaw() { return yaw; }, speed: 0, clip: null, gait: 'idle', posture: 'stand', hidden: null, oneShot: null, room: room?.id ?? null,
    camera: cam.position, note: '',
  };
  let angVel = 0, phase = 0, noteTimer = 0, moving = null, pendingStop = null;
  const setClip = (name, fade = true) => { if (st.clip !== name) { char.setClip(name, { fade }); st.clip = name; } };
  setClip(postures.stand.idle, false);
  char.update(0);
  // The root joint's rest pose in the body's frame: a root-motion clip's travel is measured against it.
  const rootBone = char.object.getObjectByName('root');
  const rootYaw = (o) => { const q = o.quaternion; return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)); };
  const restRoot = rootBone ? { x: rootBone.position.x, z: rootBone.position.z, yaw: rootYaw(rootBone) } : null;

  function flash(msg) { st.note = msg; noteTimer = 2.5; }

  // A clip that carries the body (turn, stop, crouch in and out, hide in and out): the body stays put while the root
  // joint moves, then takes over the root's travel and yaw when the clip ends or is cut short.
  function playOnce(name, { rate = 1, after, onEnd, interruptible = false, fade = true } = {}) {
    const info = clipInfo.get(name);
    if (!info) return false;
    st.oneShot = { name, duration: info.duration, rate, time: 0, after, onEnd, interruptible };
    char.setClip(name, { fade });
    char.seek(0);
    st.clip = name;
    st.speed = 0;
    moving = null;
    return true;
  }
  function absorbRoot() {
    if (!rootBone) return;
    const dx = rootBone.position.x - restRoot.x, dz = rootBone.position.z - restRoot.z;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // Body local (x, z) to world on the floor: rotY turns +Z toward +X.
    pos.x += dx * c + dz * s;
    pos.z += -dx * s + dz * c;
    yaw = wrapAngle(yaw + rootYaw(rootBone) - restRoot.yaw);
  }
  function endOnce() {
    const o = st.oneShot;
    absorbRoot();
    st.oneShot = null;
    st.clip = null;
    setClip(o.after ?? postures[st.posture].idle, false);
    char.seek(0);
    o.onEnd?.();
  }

  function interact() {
    if (st.oneShot && !st.oneShot.interruptible) return;
    if (st.oneShot) endOnce();
    if (st.hidden) {
      const t = st.hidden;
      setThing(t, 'open', 0.3);
      char.object.visible = true;
      st.hidden = null;
      // No push-out here: the door is still swinging shut and its leaf would shove the body aside.
      const done = () => setThing(t, 'closed', 0.35);
      if (!playOnce('hide_out', { after: postures[st.posture].idle, onEnd: done, fade: false })) {
        const out = t.sockets.find((s) => s.name === 'use')?.node ?? t.inst;
        out.getWorldPosition(sockPos);
        pos.set(sockPos.x, 0, sockPos.z);
        yaw = rootYaw(t.inst);
        done();
      }
      return;
    }
    const t = nearest();
    if (!t) { flash('nothing to use here'); return; }
    if (t.kind === 'hide') {
      moveTo = null;
      pendingStop = null;
      // Steps in from the use socket, which faces the hiding spot; hide_in carries the body onto the hide socket.
      const use = t.sockets.find((s) => s.name === 'use')?.node;
      if (use) {
        use.getWorldPosition(sockPos);
        pos.set(sockPos.x, 0, sockPos.z);
        const e = use.matrixWorld.elements;
        yaw = Math.atan2(e[8], e[10]);
      }
      setThing(t, 'open', 0.3);
      const inside = () => {
        st.hidden = t;
        char.object.visible = false;
        (t.sockets.find((s) => s.name === 'hide')?.node ?? t.inst).getWorldPosition(sockPos);
        pos.set(sockPos.x, 0, sockPos.z);
        setThing(t, 'closed', 0.35);
      };
      if (!playOnce('hide_in', { after: 'idle', onEnd: inside })) inside();
      flash(`hiding in ${t.instance} · E to leave`);
      return;
    }
    const wasLocked = t.state === 'locked';
    setThing(t, isOpen(t) ? 'closed' : 'open');
    flash(`${t.instance} ${t.state}${wasLocked ? ' (was locked; no logic here)' : ''}`);
  }

  function setPosture(next) {
    const before = st.posture;
    st.posture = next;
    if (st.oneShot || st.hidden || moving) return;
    // From a standstill the body crouches or rises with its transition clip.
    if (next === 'crouch' && before !== 'crouch') playOnce('crouch_in', { after: postures.crouch.idle, interruptible: true });
    else if (before === 'crouch' && next !== 'crouch') playOnce('crouch_out', { after: postures[next].idle, interruptible: true });
  }

  const desired = new THREE.Vector2();
  function input() {
    desired.set(0, 0);
    const right = new THREE.Vector2(-flat.y, flat.x);
    if (keys.has('w') || keys.has('arrowup')) desired.add(flat);
    if (keys.has('s') || keys.has('arrowdown')) desired.sub(flat);
    if (keys.has('d') || keys.has('arrowright')) desired.add(right);
    if (keys.has('a') || keys.has('arrowleft')) desired.sub(right);
    if (desired.lengthSq() > 0) return desired.normalize();
    if (moveTo) {
      desired.set(moveTo.x - pos.x, moveTo.z - pos.z);
      const d = desired.length();
      if (d < 0.15) { moveTo = null; desired.set(0, 0); return desired; }
      desired.divideScalar(d);
      // Near the click point the walk hands over to a stop clip, which covers the last few tenths of a metre.
      if (moving && d < (stopFor(moving)?.left.distance ?? 0.3) + 0.1) { moveTo = null; desired.set(0, 0); }
    }
    return desired;
  }
  const stopFor = (g) => (stops[g.clip]?.left && stops[g.clip]?.right && has(stops[g.clip].left.clip) && has(stops[g.clip].right.clip) ? stops[g.clip] : null);
  const probe = new THREE.Vector3();
  // A stop clip carries the body forward by its distance; skip it when that would end inside a wall.
  const clearAhead = (dist) => {
    probe.set(pos.x + Math.sin(yaw) * dist, 0, pos.z + Math.cos(yaw) * dist);
    const x = probe.x, z = probe.z;
    resolve(probe);
    return Math.hypot(probe.x - x, probe.z - z) < 0.03;
  };

  function pickTurn(diff) {
    const a = Math.abs(diff) * 180 / Math.PI, left = diff > 0;
    if (a <= 112) return left ? turnClips.left90 : turnClips.right90;
    if (a <= 157) return left ? turnClips.left135 : turnClips.right135;
    return left ? (turnClips.left180 ?? turnClips.turn180) : (turnClips.right180 ?? turnClips.turn180);
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (useQueued) { useQueued = false; interact(); }
    if (postureQueued) { postureQueued = false; setPosture(postureCycle[(postureCycle.indexOf(st.posture) + 1) % postureCycle.length]); }
    if (noteTimer > 0 && (noteTimer -= dt) <= 0) st.note = '';
    stepThings(dt);
    root.updateMatrixWorld(true);
    for (const sh of shapes) if (sh.dynamic) sh.box = floorBox(sh);

    const posture = postures[st.posture];
    const fast = keys.has('shift');
    const gait = fast ? gaits.run : posture.gait;
    const want = st.hidden ? desired.set(0, 0) : input();
    const mag = Math.min(1, want.length());

    if (st.oneShot) {
      const o = st.oneShot;
      if (o.interruptible && mag > 0.01) endOnce();
      else {
        const step = Math.min(dt * o.rate, Math.max(0, o.duration - 1e-3 - o.time));
        char.update(step);
        o.time += step;
        if (o.time >= o.duration - 2e-3) endOnce();
        st.gait = o.name;
        placeBody();
        camera(dt);
        return;
      }
    }
    if (st.hidden) { st.gait = 'hidden'; placeBody(); camera(dt); return; }

    let rate = 1;
    if (mag > 0.01) {
      pendingStop = null;
      const target = Math.atan2(want.x, want.y);
      const diff = wrapAngle(target - yaw);
      // From a standstill a big turn steps round with the rig's turn clip (stepTurnAboveDeg); crouched it is keyed.
      if (!moving && st.posture !== 'crouch' && Math.abs(diff) > stepTurnAbove) {
        const name = pickTurn(diff);
        if (name && playOnce(name, { rate: fast ? turnAlerted / turnRelaxed : 1, after: posture.idle })) { placeBody(); camera(dt); return; }
      }
      // Eased turn: angular speed eases in, and eases out as the facing nears the target.
      const maxW = gait.turnRate;
      const wantW = Math.sign(diff) * Math.min(maxW, Math.abs(diff) * 5);
      angVel += THREE.MathUtils.clamp(wantW - angVel, -maxW * 10 * dt, maxW * 10 * dt);
      yaw = wrapAngle(yaw + (Math.abs(angVel * dt) > Math.abs(diff) ? diff : angVel * dt));
      const along = THREE.MathUtils.clamp(Math.cos(diff) * 1.25, 0, 1);
      const targetSpeed = gait.speed * mag * along;
      const ramp = targetSpeed > st.speed ? gait.speed / accelTime : gait.speed / decelTime;
      st.speed += THREE.MathUtils.clamp(targetSpeed - st.speed, -ramp * dt, ramp * dt);
      if (!moving) {
        moving = gait;
        setClip(gait.clip);
        char.seek(0);
        phase = 0;
      } else if (gait !== moving && Math.abs(st.speed - gait.speed) <= Math.abs(st.speed - moving.speed)) {
        // A gait change cross-fades once the speed is nearer the new gait; the player keeps the cycle phase.
        moving = gait;
        setClip(gait.clip);
      }
    } else {
      angVel = 0;
      if (moving && !pendingStop) {
        const sp = stopFor(moving);
        const dist = sp ? Math.max(sp.left.distance, sp.right.distance) + 0.15 : 0;
        if (sp && st.speed > moving.speed * 0.6 && clearAhead(dist)) {
          // Wait for the next heel strike that has a stop clip, then play it from there.
          const frames = clipInfo.get(moving.clip).duration * 30;
          const now = phase * frames;
          const ahead = (f) => ((f - now) % frames + frames) % frames;
          pendingStop = ahead(sp.left.fromFrame) <= ahead(sp.right.fromFrame) ? { ...sp.left, wait: ahead(sp.left.fromFrame) } : { ...sp.right, wait: ahead(sp.right.fromFrame) };
        }
      }
      if (!pendingStop) st.speed = Math.max(0, st.speed - (moving?.speed ?? 1) / decelTime * dt);
    }
    if (moving) {
      if (st.speed < 0.05 && mag <= 0.01 && !pendingStop) {
        moving = null;
        setClip(posture.idle);
        st.speed = 0;
      } else {
        // Played at speed over the gait's speed (times its table rate), so planted feet do not skate.
        rate = THREE.MathUtils.clamp((st.speed / moving.speed) * (moving.rate ?? 1), 0.3, 1.8);
      }
    }
    st.gait = moving ? moving.clip : posture.idle;

    const step = st.speed * dt;
    const bx = pos.x, bz = pos.z;
    pos.x += Math.sin(yaw) * step;
    pos.z += Math.cos(yaw) * step;
    resolve(pos);
    if (moveTo && step > 0) {
      // A click into a wall ends where the body stops making headway.
      const moved = Math.hypot(pos.x - bx, pos.z - bz);
      moveTo.stuck = moved < step * 0.2 ? moveTo.stuck + dt : 0;
      if (moveTo.stuck > 0.3) moveTo = null;
    }
    char.setRate(rate);
    const clipDur = moving ? clipInfo.get(moving.clip).duration : 1;
    let adv = dt * rate;
    if (pendingStop) {
      const toStrike = pendingStop.wait / 30;
      if (adv >= toStrike) {
        // Land exactly on the strike frame, then hand over to the stop clip, which starts on that pose.
        char.update(toStrike);
        const sp = pendingStop;
        pendingStop = null;
        playOnce(sp.clip, { after: posture.idle, interruptible: true, fade: false });
        placeBody();
        camera(dt);
        return;
      }
      pendingStop.wait -= adv * 30;
    }
    char.update(adv);
    phase = (phase + adv / clipDur) % 1;
    placeBody();
    camera(dt);
  }

  const bodyAt = new THREE.Vector3();
  function placeBody() {
    char.object.position.set(pos.x, 0, pos.z);
    char.object.rotation.set(0, yaw, 0);
    char.object.updateMatrixWorld(true);
    // The camera and the room follow the root joint, which a root-motion clip carries ahead of the body.
    if (rootBone) rootBone.getWorldPosition(bodyAt); else bodyAt.copy(pos);
    const r = roomAt(bodyAt.x, bodyAt.z);
    // In a doorway gap (no room) the last room stays in focus, so the cut-away does not flicker.
    if (r && r !== room) { room = r; sv.setFocus(r.id); st.room = r.id; }
  }

  function camera(dt) {
    const vx = st.hidden ? 0 : Math.sin(yaw) * st.speed, vz = st.hidden ? 0 : Math.cos(yaw) * st.speed;
    let ax = vx * LOOK_AHEAD_S, az = vz * LOOK_AHEAD_S;
    const al = Math.hypot(ax, az);
    if (al > LOOK_AHEAD_MAX) { ax *= LOOK_AHEAD_MAX / al; az *= LOOK_AHEAD_MAX / al; }
    follow.ax = smoothDamp(follow.ax, ax, follow.avx, LOOK_AHEAD_SMOOTH, dt);
    follow.az = smoothDamp(follow.az, az, follow.avz, LOOK_AHEAD_SMOOTH, dt);
    follow.x = smoothDamp(follow.x, bodyAt.x + follow.ax, follow.vx, CAMERA_SMOOTH, dt);
    follow.z = smoothDamp(follow.z, bodyAt.z + follow.az, follow.vz, CAMERA_SMOOTH, dt);
    zoom.now += (zoom.want - zoom.now) * (1 - Math.exp(-dt * 8));
    cam.position.set(follow.x, 0.9, follow.z).add(cam.isOrthographicCamera ? offset : offset.clone().multiplyScalar(1 / zoom.now));
    if (cam.isOrthographicCamera) cam.zoom = zoom.now;
    const g = st.hidden ? 'hidden' : st.gait;
    hud.textContent = `WALK · ${st.speed.toFixed(2)} m/s · ${g}${moving?.proposed ? gameWalkNote : ''} · ${keys.has('shift') ? 'run' : st.posture} · ${room?.label ?? room?.id ?? '-'}${st.note ? ' · ' + st.note : ''}   WASD/click move · Shift run · C stand/sneak/crouch · E use · wheel zoom · Esc exit`;
  }
  placeBody();
  camera(1);
  follow.x = bodyAt.x; follow.z = bodyAt.z;
  camera(1 / 60);

  return {
    sv,
    state: st,
    things,
    // World yaw of the hips, for automated checks that a turn clip hands over without a jump.
    hipsPos() { const h = char.object.getObjectByName('hips'); if (!h) return undefined; h.updateWorldMatrix(true, false); return h.getWorldPosition(new THREE.Vector3()).toArray(); },
    hipsYaw() { const h = char.object.getObjectByName('hips'); if (!h) return undefined; h.updateWorldMatrix(true, false); const e = h.matrixWorld.elements; return Math.atan2(e[8], e[10]); },
    update,
    camera(aspect) {
      if (cam.isOrthographicCamera) Object.assign(cam, { left: -halfH * aspect, right: halfH * aspect, top: halfH, bottom: -halfH });
      else cam.aspect = aspect;
      cam.updateProjectionMatrix();
      return cam;
    },
    dispose() {
      removeEventListener('keydown', onKeyDown, true);
      removeEventListener('keyup', onKeyUp, true);
      removeEventListener('blur', onBlur);
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'dblclick']) removeEventListener(t, onPointer, true);
      removeEventListener('wheel', onWheel, { capture: true });
      hud.remove();
      if (hint) hint.style.display = hintDisplay ?? '';
      root.remove(char.object);
      char.dispose();
      if (baked) baked.visible = bakedVisible;
      sv.setFocus(focusBefore);
    },
  };
}
