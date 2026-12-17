// Scenes for the viewer: one out/scenes/<id>.glb read with Three's GLTFLoader (skins, the scene's one looping
// animation, KHR_lights_punctual lights, glTF cameras) plus what the file carries in extras.forge:
//   lighting (ambient, background, exposure), per-light shadow flags, per-node castShadow;
//   rooms, cutFor and cutBand: walls-down by default (every camera-side wall and tall prop at cut.low, about
//   0.9 m, level-wide) and the room in focus cut to the stub; 'walls-up' keeps only the focus cut;
//   occluders and clipFan / clipBeam: the guard's view cone and torch beam stop at walls;
//   bounds on characters: culled with a sphere around the hips instead of never;
//   outline on characters: a role-colour outline on every visible body, and a role-colour rim (not a fill) on the
//   parts something hides (the x-ray).
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clipFan, occluderEdges, rayDistance } from './scene-vision.js';

const forge = (o) => o?.userData?.forge ?? {};
// The nearest node up the tree that says whether it casts (a multi-primitive node's meshes are its children).
const castsShadow = (o) => { for (let p = o; p; p = p.parent) { const f = forge(p); if ('castShadow' in f) return f.castShadow; } return true; };

// '#rrggbb' as sRGB floats: the role materials below write their colour straight to the canvas.
const srgb = (hex) => [1, 3, 5].map((i) => parseInt(String(hex).replace('#', '').padStart(6, '0').slice(i - 1, i + 1), 16) / 255);

// A role-colour material from MeshNormalMaterial, which keeps skinning and gives the view-space normal:
//   'rim': x-ray of hidden parts, a fresnel rim plus a sparse 1-in-4 dither, so it reads as "a person behind this"
//          without the flat slab the round-4 critics flagged (V4-3);
//   'hull': an inverted hull pushed out along the bind-pose normal, drawn on back faces (the visible outline).
export const BODY_LIFT = 0.6;
export function roleMaterial(THREE, hex, kind, thickness = 0.05) {
  const m = kind === 'rim'
    // Opaque, with discard instead of alpha: a transparent material would draw after the bodies and rim their own
    // far side too.
    ? new THREE.MeshNormalMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false })
    : new THREE.MeshNormalMaterial({ side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRole = { value: new THREE.Vector3(...srgb(hex)) };
    sh.uniforms.uThick = { value: thickness };
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform float opacity;', 'uniform float opacity;\nuniform vec3 uRole;')
      .replace('gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );', kind === 'rim'
        ? 'float rim = smoothstep( 0.35, 0.8, 1.0 - abs( normalize( normal ).z ) );\n\tbool dither = mod( floor( gl_FragCoord.x ) + floor( gl_FragCoord.y ) * 2.0, 4.0 ) < 1.0;\n\tif ( rim < 0.5 && !dither ) discard;\n\tgl_FragColor = vec4( uRole * ( rim < 0.5 ? 0.8 : 1.0 ), 1.0 );'
        : 'gl_FragColor = vec4( uRole, 1.0 );');
    if (kind === 'hull') {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uThick;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed += normalize( normal ) * uThick;');
    }
  };
  m.customProgramCacheKey = () => `forge-role-${kind}`;
  return m;
}

export function parseScene(THREE, buf) {
  return new Promise((resolve, reject) => new GLTFLoader().parse(buf, '', resolve, reject));
}

export async function createScenePlayer(THREE, buf) {
  const gltf = await parseScene(THREE, buf);
  const root = gltf.scene;
  // Scenes built before round 3 kept their values in plain extras.
  const extras = root.userData?.forge ?? root.userData ?? {};
  const lighting = extras.lighting ?? {};
  const amb = lighting.ambient;
  if (amb) root.add(new THREE.HemisphereLight(new THREE.Color(amb.sky), new THREE.Color(amb.ground), amb.illuminance));
  root.updateWorldMatrix(true, true);
  const win = extras.window;
  const centre = win ? new THREE.Vector3(win.x + win.w / 2, 0, win.z + win.d / 2) : new THREE.Vector3();
  // The fallback box until setFocus fits the play area (below).
  const reach = win ? Math.hypot(win.w, win.d) / 2 + 2 : 20;

  const cuttable = [];
  const characters = [];
  const fans = [];
  const beams = [];
  const lights = [];
  root.traverse((o) => {
    if (forge(o).cutFor) cuttable.push(o);
    if (forge(o).clipFan) fans.push(o);
    if (forge(o).clipBeam) beams.push({ node: o, base: o.scale.z });
    if (o.isMesh) {
      const vfx = o.material?.userData?.forge?.vfx ?? o.material?.userData?.vfx;
      if (vfx) {
        // Effect materials glow on their own; additive ones must not write depth (vfx-manifest blend and depthWrite).
        if (vfx.blend === 'additive') o.material.blending = THREE.AdditiveBlending;
        o.material.depthWrite = vfx.depthWrite ?? !o.material.transparent;
        o.castShadow = false;
        o.receiveShadow = false;
      } else {
        o.castShadow = castsShadow(o);
        o.receiveShadow = true;
      }
    }
    if (o.isPointLight || o.isSpotLight || o.isDirectionalLight) lights.push(o);
  });
  // Only lights the file marks cast (extras.forge.shadow); everything else lights without a shadow pass.
  for (const o of lights) {
    o.castShadow = Boolean(forge(o).shadow);
    if (!o.castShadow) continue;
    o.shadow.bias = -0.002;
    o.shadow.normalBias = 0.03;
    if (o.isDirectionalLight) {
      // A sun's shadow box is centred on the light: move the light over the scene window, keeping its direction.
      const dir = new THREE.Vector3().subVectors(o.target.getWorldPosition(new THREE.Vector3()), o.getWorldPosition(new THREE.Vector3())).normalize();
      o.position.copy(centre).addScaledVector(dir, -40);
      o.updateMatrixWorld(true);
      Object.assign(o.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 });
      o.shadow.mapSize.set(1024, 1024);
    } else {
      o.shadow.camera.near = 0.1;
      o.shadow.mapSize.set(512, 512);
    }
    o.shadow.camera.updateProjectionMatrix();
  }

  // Characters: a per-frame sphere around the hips (extras.forge.bounds.cullRadius) and the x-ray silhouette.
  const skinned = [];
  root.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
  for (const o of skinned) {
    let node = o;
    while (node && !forge(node).character) node = node.parent;
    const f = forge(node);
    const hips = f.bounds ? root.getObjectByName(f.bounds.cullCenter) : null;
    if (hips) {
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), f.bounds.cullRadius);
      characters.push({ mesh: o, hips });
    } else o.frustumCulled = false;
    if (f.outline) {
      // Bodies sit one value step above the night floors (A4-6): a self-lit share of their own colour, so a dark
      // uniform still separates from a dark floor where no lamp reaches it.
      for (const m of [o.material].flat()) if (m.emissive && !m.userData.lifted) { m.emissive.copy(m.color).multiplyScalar(BODY_LIFT); m.userData.lifted = true; }
      // Visible body: a thin role-colour hull, so characters read against floors darker or lighter than them (A4-6).
      const hull = new THREE.SkinnedMesh(o.geometry, roleMaterial(THREE, f.outline.color, 'hull'));
      hull.bind(o.skeleton, o.bindMatrix);
      hull.renderOrder = 2;
      hull.castShadow = false;
      hull.receiveShadow = false;
      hull.userData.outline = true;
      o.parent.add(hull);
      if (hips) { hull.boundingSphere = o.boundingSphere; characters.push({ mesh: hull, hips, shared: true }); } else hull.frustumCulled = false;
      // Hidden parts: drawn after the set and before the bodies (renderOrder), only where the set is nearer. Drawn
      // after the bodies it would also cover their own far side.
      const sil = new THREE.SkinnedMesh(o.geometry, roleMaterial(THREE, f.outline.color, 'rim'));
      sil.bind(o.skeleton, o.bindMatrix);
      sil.renderOrder = 1;
      sil.castShadow = false;
      sil.receiveShadow = false;
      sil.userData.silhouette = true;
      o.renderOrder = 2;
      o.parent.add(sil);
      if (hips) { sil.boundingSphere = o.boundingSphere; characters.push({ mesh: sil, hips, shared: true }); } else sil.frustumCulled = false;
    }
  }

  // View cones: the effect's own meshes give way to a fan rebuilt each frame against the occluders.
  const occluders = extras.occluders ?? [];
  const fanViews = fans.map((node) => {
    const f = forge(node).clipFan;
    // The effect's rim colour gives the fan: a faint fill and a solid outline, the read the shipped cone gives.
    let rim = null;
    node.traverse((m) => { if (m.isMesh) { if (!rim || /rim|arc/.test(m.material.name)) rim = m.material; m.visible = false; } });
    const colour = (rim?.emissive && rim.emissive.getHex() ? rim.emissive : rim?.color) ?? new THREE.Color(0xffe2a6);
    const steps = 48;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((steps + 2) * 3), 3));
    const idx = [];
    for (let k = 0; k < steps; k++) idx.push(0, k + 2, k + 1);
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    // Shares the fan's vertices without its index: an indexed line would draw every spoke.
    const rimGeo = new THREE.BufferGeometry();
    rimGeo.setAttribute('position', geo.attributes.position);
    const outline = new THREE.LineLoop(rimGeo, new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
    outline.frustumCulled = false;
    outline.renderOrder = 3;
    root.add(mesh, outline);
    return { node, f, mesh, steps };
  });
  const beamEdges = occluderEdges(occluders, { minTop: 1.2 });

  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  function afterPose() {
    root.updateMatrixWorld(true);
    for (const c of characters) {
      if (c.shared) continue;
      c.hips.getWorldPosition(c.mesh.boundingSphere.center);
    }
    for (const fv of fanViews) {
      fv.node.matrixWorld.decompose(v, q, s);
      const e = fv.node.matrixWorld.elements;
      const yaw = Math.atan2(e[8], e[10]) * 180 / Math.PI;
      const radii = clipFan([v.x, v.z], yaw, fv.f.halfAngleDeg, fv.f.range, occluders, fv.steps);
      const pos = fv.mesh.geometry.attributes.position;
      const y = (fv.f.y ?? 0.01) + v.y;
      pos.setXYZ(0, v.x, y, v.z);
      radii.forEach((r, k) => {
        const a = (yaw - fv.f.halfAngleDeg + (2 * fv.f.halfAngleDeg * k) / fv.steps) * Math.PI / 180;
        pos.setXYZ(k + 1, v.x + Math.sin(a) * r, y, v.z + Math.cos(a) * r);
      });
      pos.needsUpdate = true;
    }
    for (const b of beams) {
      const e = b.node.parent.matrixWorld.elements;
      b.node.parent.getWorldPosition(v);
      const h = Math.hypot(e[8], e[10]);
      if (h < 1e-3) continue;
      const len = forge(b.node).clipBeam.length;
      // The beam leans down; its run along the floor plane is shortened by the same factor as the ray.
      const hit = rayDistance([v.x, v.z], [e[8] / h, e[10] / h], len * h / Math.hypot(e[8], e[9], e[10]), beamEdges);
      b.node.scale.z = b.base * Math.min(1, hit / (len * h / Math.hypot(e[8], e[9], e[10])));
    }
  }

  const rooms = extras.rooms ?? [];
  const state = { playing: true, time: 0, camera: null, focus: null, cutMode: extras.cutPolicy?.default ?? 'walls-down' };
  function applyCut() {
    const down = state.cutMode === 'walls-down';
    for (const o of cuttable) {
      const f = forge(o);
      o.visible = !((state.focus && f.cutFor.includes(state.focus)) || (down && f.cutBand === 'low'));
    }
  }
  // Round-4 tech T4-3, T4-5 (engine/scene-budget.mjs measures the same): the moon's shadow box covers the play area,
  // the focus room plus 4 m (the whole window with no focus), so its pass draws that area and its texels stay dense
  // on a whole level; and at most LIGHT_POOL non-shadow lamps are lit, those nearest the play area. The lit count
  // stays the same on every focus change, so Three never recompiles a shader for it.
  const LIGHT_POOL = extras.lightPool?.size ?? 8;
  const pool = lights.filter((o) => !o.castShadow && !o.isDirectionalLight);
  function fitPlayArea() {
    const r = rooms.find((q) => q.id === state.focus);
    const rects = r ? r.rects : win ? [{ x: win.x, z: win.z, w: win.w, d: win.d }] : null;
    if (!rects) return;
    const m = r ? 4 : 0;
    const x0 = Math.min(...rects.map((q) => q.x)) - m, x1 = Math.max(...rects.map((q) => q.x + q.w)) + m;
    const z0 = Math.min(...rects.map((q) => q.z)) - m, z1 = Math.max(...rects.map((q) => q.z + q.d)) + m;
    const mid = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    for (const o of lights) {
      if (!o.isDirectionalLight || !o.castShadow) continue;
      const dir = new THREE.Vector3().subVectors(o.target.getWorldPosition(new THREE.Vector3()), o.getWorldPosition(new THREE.Vector3())).normalize();
      o.position.copy(mid).addScaledVector(dir, -40);
      o.updateMatrixWorld(true);
      // The shadow camera looks down `dir` with +Y up: its right and up axes bound the area's corners, floor to wall top.
      const zAx = dir.clone().negate(), xAx = new THREE.Vector3(0, 1, 0).cross(zAx).normalize(), yAx = zAx.clone().cross(xAx);
      let l = Infinity, rr = -Infinity, b = Infinity, t = -Infinity;
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) for (const y of [0, 3]) {
        const p = new THREE.Vector3(x, y, z).sub(o.position);
        l = Math.min(l, p.dot(xAx)); rr = Math.max(rr, p.dot(xAx)); b = Math.min(b, p.dot(yAx)); t = Math.max(t, p.dot(yAx));
      }
      Object.assign(o.shadow.camera, { left: l, right: rr, top: t, bottom: b, near: 1, far: 80 });
      o.shadow.camera.updateProjectionMatrix();
    }
    if (pool.length > LIGHT_POOL) {
      const at = new THREE.Vector3();
      const ranked = pool.map((o) => [o, o.getWorldPosition(at).setY(0).distanceTo(mid)]).sort((p, q) => p[1] - q[1]);
      ranked.forEach(([o], k) => { o.visible = k < LIGHT_POOL; });
    }
  }
  function setFocus(id) { state.focus = id ?? null; applyCut(); fitPlayArea(); }
  // 'walls-down' (the default) or 'walls-up' (focus cut only, for photo mode).
  function setCutMode(mode) { state.cutMode = mode; applyCut(); }
  setFocus(extras.focus ?? null);

  const mixer = new THREE.AnimationMixer(root);
  const clip = gltf.animations[0];
  const action = clip ? mixer.clipAction(clip) : null;
  action?.play();
  mixer.setTime(0);
  afterPose();
  const cameras = {};
  root.traverse((o) => { if (o.isCamera) cameras[forge(o).camera ?? forge(o.parent).camera ?? o.userData?.camera ?? o.name] = o; });
  return {
    object: root,
    extras,
    lighting,
    rooms,
    duration: clip?.duration ?? 0,
    cameras,
    state,
    setFocus,
    setCutMode,
    update(dt) { if (state.playing && action) { state.time = (state.time + dt) % clip.duration; mixer.setTime(state.time); } afterPose(); },
    seek(t) { state.time = clip ? ((t % clip.duration) + clip.duration) % clip.duration : 0; mixer.setTime(state.time); afterPose(); },
    setPlaying(p) { state.playing = p; },
    // A file camera, fitted to the canvas aspect; null hands the view back to the viewer's orbit camera.
    camera(id, aspect) {
      const c = id ? cameras[id] : null;
      if (!c) return null;
      if (c.isOrthographicCamera) {
        const h = (c.top - c.bottom) / 2;
        Object.assign(c, { left: -h * aspect, right: h * aspect });
      } else c.aspect = aspect;
      c.updateProjectionMatrix();
      return c;
    },
    dispose() {
      root.traverse((o) => { if (!o.userData.silhouette && !o.userData.outline) o.geometry?.dispose(); o.material?.dispose(); });
      for (const o of lights) o.shadow?.map?.dispose();
      mixer.stopAllAction();
    },
  };
}
