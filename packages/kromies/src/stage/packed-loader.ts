import type { LoadingManager } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type Decoder = Parameters<GLTFLoader['setMeshoptDecoder']>[0];

/** A loader of our models, which are packed, with what unpacks them. */
export function packedLoader(decoder: Decoder) {
  return class extends GLTFLoader {
    constructor(manager?: LoadingManager) {
      super(manager);
      this.setMeshoptDecoder(decoder);
    }
  };
}
