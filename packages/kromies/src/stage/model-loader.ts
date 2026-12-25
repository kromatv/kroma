import type { LoadingManager } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Reads our models, which are packed. */
export class ModelLoader extends GLTFLoader {
  constructor(manager?: LoadingManager) {
    super(manager);
    this.setMeshoptDecoder(MeshoptDecoder);
  }
}
