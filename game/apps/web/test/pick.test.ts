import { describe, expect, it } from "vitest";
import * as THREE from "../src/iso/vendor/three.module.js";
import { pickFloor, projectFloor, type IsoCam } from "../src/iso/pick.js";

const W = 1280;
const H = 720;
const cam: IsoCam = { x: 20.3, y: 11.7, halfW: 12, halfH: 6.75 };

// The renderer's own camera: 60 units out at 35 degrees down and 45 around, looking at the target.
function threeCam(c: IsoCam): any {
  const e = (35 * Math.PI) / 180;
  const y = (45 * Math.PI) / 180;
  const o = new THREE.OrthographicCamera(-c.halfW, c.halfW, c.halfH, -c.halfH, 0.1, 400);
  o.position.set(c.x + 60 * Math.cos(e) * Math.sin(y), 60 * Math.sin(e), c.y + 60 * Math.cos(e) * Math.cos(y));
  o.lookAt(c.x, 0, c.y);
  o.updateMatrixWorld();
  return o;
}

describe("pick ray to tile", () => {
  it("the screen spot of a tile centre picks that tile", () => {
    const o = threeCam(cam);
    for (const [tx, ty] of [[20, 11], [14, 8], [27, 15], [19, 4]] as const) {
      const v = new THREE.Vector3(tx + 0.5, 0, ty + 0.5).project(o);
      const sx = ((v.x + 1) / 2) * W;
      const sy = ((1 - v.y) / 2) * H;
      const p = pickFloor(cam, sx, sy, W, H)!;
      expect([p.tx, p.ty]).toEqual([tx, ty]);
      expect(p.x).toBeCloseTo(tx + 0.5, 6);
      expect(p.y).toBeCloseTo(ty + 0.5, 6);
    }
  });

  it("agrees with a Three.js raycast against the floor plane", () => {
    const o = threeCam(cam);
    const ray = new THREE.Raycaster();
    const hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    for (const [sx, sy] of [[0, 0], [W, H], [640, 360], [100, 650], [1111, 37]] as const) {
      ray.setFromCamera(new THREE.Vector2((sx / W) * 2 - 1, 1 - (sy / H) * 2), o);
      expect(ray.ray.intersectPlane(plane, hit)).not.toBeNull();
      const p = pickFloor(cam, sx, sy, W, H)!;
      expect(p.x).toBeCloseTo(hit.x, 6);
      expect(p.y).toBeCloseTo(hit.z, 6);
    }
  });

  it("the screen centre is the camera target, and project inverts pick", () => {
    const c = pickFloor(cam, W / 2, H / 2, W, H)!;
    expect(c.x).toBeCloseTo(cam.x, 9);
    expect(c.y).toBeCloseTo(cam.y, 9);
    const p = pickFloor(cam, 300, 500, W, H)!;
    const s = projectFloor(cam, p, W, H);
    expect(s.x).toBeCloseTo(300, 6);
    expect(s.y).toBeCloseTo(500, 6);
  });
});
