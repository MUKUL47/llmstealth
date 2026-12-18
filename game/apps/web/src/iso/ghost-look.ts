// The last-seen ghost of a guard who went out of sight (3D critic round 2, fix 6): the forge VFX drew him as a pale
// full-bodied person, easy to take for a live guard. Here he is a desaturated stipple with a hard outline and a
// "LAST SEEN" tag, so he reads as a memory, never as someone standing there.
import * as THREE from "./vendor/three.module.js";

type T = any;

export const GHOST_COLOR = "#9aa6b8";
// Peak opacity of the stipple and the outline once fade() has scaled them.
export const GHOST_FILL = 0.55;
export const GHOST_EDGE = 0.9;
// Every other pixel in a 2x2 checker, so the figure is see-through without sorting against the set.
export const STIPPLE_GLSL = "if ( mod( floor( gl_FragCoord.x ) + floor( gl_FragCoord.y ), 2.0 ) < 1.0 ) discard;";

let tagTex: T;
function tagTexture(): T {
  if (tagTex) return tagTex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 48;
  const g = c.getContext("2d")!;
  g.font = "700 26px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 6;
  g.strokeStyle = "rgba(11,14,20,0.85)";
  g.strokeText("LAST SEEN", 128, 25);
  g.fillStyle = GHOST_COLOR;
  g.fillText("LAST SEEN", 128, 25);
  tagTex = new THREE.CanvasTexture(c);
  tagTex.colorSpace = THREE.SRGBColorSpace;
  return tagTex;
}

// Re-skins a ghost instance (forge VFX or plain stand-in) in place; `peak` is the fade multiplier the caller uses, so
// the materials' base opacities land on GHOST_FILL and GHOST_EDGE at full strength.
export function ghostLook(o: T, peak: number): T {
  const meshes: T[] = [];
  o.traverse((n: T) => n.isMesh && meshes.push(n));
  const mats: T[] = [];
  const color = new THREE.Color(GHOST_COLOR);
  let top = 1.7;
  for (const m of meshes) {
    m.material?.dispose?.();
    const fill = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
    fill.onBeforeCompile = (sh: T) => {
      sh.fragmentShader = sh.fragmentShader.replace("void main() {", `void main() {\n\t${STIPPLE_GLSL}`);
    };
    fill.customProgramCacheKey = () => "ghost-stipple";
    fill.userData.baseOpacity = GHOST_FILL / peak;
    m.material = fill;
    mats.push(fill);
    const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
    edgeMat.userData.baseOpacity = GHOST_EDGE / peak;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 50), edgeMat);
    edges.renderOrder = m.renderOrder;
    edges.frustumCulled = false;
    m.add(edges);
    mats.push(edgeMat);
    m.geometry.computeBoundingBox?.();
    const bb = m.geometry.boundingBox;
    if (bb) top = Math.max(top, bb.max.y + m.position.y);
  }
  const tagMat = new THREE.SpriteMaterial({ map: tagTexture(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  tagMat.userData.baseOpacity = GHOST_EDGE / peak;
  const tag = new THREE.Sprite(tagMat);
  tag.scale.set(1.8, 0.34, 1);
  tag.position.y = top + 0.3;
  tag.renderOrder = 6;
  o.add(tag);
  mats.push(tagMat);
  o.userData.mats = mats;
  return o;
}
