// Loose types for the vendored Three.js r187 GLTFLoader (MIT, LICENSE_three_MIT), copied from forge/viewer/vendor.
export class GLTFLoader {
  constructor(manager?: unknown);
  parse(data: ArrayBuffer | string, path: string, onLoad: (gltf: any) => void, onError?: (err: unknown) => void): void;
  parseAsync(data: ArrayBuffer | string, path: string): Promise<any>;
  loadAsync(url: string): Promise<any>;
}
