import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt-decoder';
import { packedLoader } from './packed-loader';

async function bytesOf(model: string): Promise<ArrayBuffer> {
  const { localUri, uri } = await Asset.fromModule(model).downloadAsync();
  return new File(localUri ?? uri).arrayBuffer();
}

/** Reads our models from the files of the app, and unpacks them without WebAssembly. */
export class ModelLoader extends packedLoader(MeshoptDecoder) {
  override load(...[model, onLoad, , onError]: Parameters<GLTFLoader['load']>): void {
    const fail = (error: unknown) => onError?.(error);
    bytesOf(model).then((bytes) => this.parse(bytes, '', onLoad, fail), fail);
  }
}
