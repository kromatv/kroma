import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Lets a loader read our models, which are packed. */
export function unpacked(loader: GLTFLoader): void {
  loader.setMeshoptDecoder(MeshoptDecoder);
}
