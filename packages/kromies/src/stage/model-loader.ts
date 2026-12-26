import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { packedLoader } from './packed-loader';

/** Reads our models. */
export class ModelLoader extends packedLoader(MeshoptDecoder) {}
