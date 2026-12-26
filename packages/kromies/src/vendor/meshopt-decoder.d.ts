import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Unpacks a model in plain JavaScript, for an engine with no WebAssembly. */
export const MeshoptDecoder: Parameters<GLTFLoader['setMeshoptDecoder']>[0];
