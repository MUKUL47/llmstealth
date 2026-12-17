// Optional bloom for scenes (art round 4, VI4-1): the emissives the forge ships (exit chevrons, rack LEDs, objective
// ring, door status bars, lamp pools) glow instead of reading as flat paint. Off by default: on a software renderer
// it costs far more than the 1 ms the art brief allows; the scene's lighting.post.bloom carries the settings.
// One HDR render target, a bright pass and a separable blur at quarter size, then a composite that tone-maps.
export function createBloom(THREE, renderer, opts = {}) {
  const o = { threshold: 0.8, strength: 0.6, radius: 1, ...opts };
  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false };
  const scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const a = new THREE.WebGLRenderTarget(1, 1, rtOpts), b = new THREE.WebGLRenderTarget(1, 1, rtOpts);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const bright = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, uThreshold: { value: o.threshold } }, vertexShader: vert, toneMapped: false,
    fragmentShader: 'uniform sampler2D tSrc; uniform float uThreshold; varying vec2 vUv; void main() { vec3 c = texture2D(tSrc, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.4, l), 1.0); }' });
  const blur = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: vert, toneMapped: false,
    fragmentShader: `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
      void main() { vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
        c += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.316;
        c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0); }` });
  // ShaderMaterial gets the renderer's tone mapping and output colour space from these two chunks.
  const comp = new THREE.ShaderMaterial({ uniforms: { tScene: { value: null }, tBloom: { value: null }, uStrength: { value: o.strength } }, vertexShader: vert,
    fragmentShader: `uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uStrength; varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uStrength, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, cam); };
  let w = 0, h = 0;
  return {
    options: o,
    render(scn, camera) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      if (size.x !== w || size.y !== h) {
        w = size.x; h = size.y;
        scene.setSize(w, h);
        a.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); b.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
      }
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(scene);
      renderer.render(scn, camera);
      bright.uniforms.tSrc.value = scene.texture; pass(bright, a);
      for (let i = 0; i < o.radius; i++) {
        blur.uniforms.tSrc.value = a.texture; blur.uniforms.uDir.value.set(1 / a.width, 0); pass(blur, b);
        blur.uniforms.tSrc.value = b.texture; blur.uniforms.uDir.value.set(0, 1 / a.height); pass(blur, a);
      }
      comp.uniforms.tScene.value = scene.texture; comp.uniforms.tBloom.value = a.texture; comp.uniforms.uStrength.value = o.strength;
      pass(comp, prev);
    },
    dispose() { for (const t of [scene, a, b]) t.dispose(); for (const m of [bright, blur, comp]) m.dispose(); quad.geometry.dispose(); },
  };
}
