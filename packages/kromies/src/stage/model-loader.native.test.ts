import { readFile } from 'node:fs/promises';
import { type BufferGeometry, Mesh, type Object3D } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelLoader } from './model-loader';

const files = vi.hoisted(() => ({
  keep: vi.fn((model: string): string | null => `file:///app/${model}`),
  read: vi.fn((_uri: string) => Promise.resolve(new ArrayBuffer(0))),
}));

vi.mock('expo-asset', () => ({
  Asset: {
    fromModule: (model: string) => ({
      downloadAsync: () => Promise.resolve({ localUri: files.keep(model), uri: model }),
    }),
  },
}));

vi.mock('expo-file-system', () => ({
  File: class {
    readonly arrayBuffer: () => Promise<ArrayBuffer>;

    constructor(uri: string) {
      this.arrayBuffer = () => files.read(uri);
    }
  },
}));

async function bytesOf(model: string): Promise<ArrayBuffer> {
  const file = await readFile(new URL(`../assets/${model}`, import.meta.url));
  const bytes = new ArrayBuffer(file.byteLength);
  new Uint8Array(bytes).set(file);
  return bytes;
}

function load(model: string): Promise<GLTF> {
  const loader = new ModelLoader();
  return new Promise((resolve, reject) => loader.load(model, resolve, undefined, reject));
}

function cornersOf({ attributes, index }: BufferGeometry): Record<string, number[]> {
  const read = ({ count, itemSize }: { count: number; itemSize: number }, name: string) =>
    Array.from(
      { length: count * itemSize },
      (_, at) =>
        attributes[name]?.getComponent(Math.floor(at / itemSize), at % itemSize) ?? Number.NaN,
    );
  const named = Object.entries(attributes).map(([name, corners]) => [name, read(corners, name)]);
  return { ...Object.fromEntries(named), index: Array.from(index?.array ?? []) };
}

function shapesOf(model: Object3D): Record<string, number[]>[] {
  const shapes: Record<string, number[]>[] = [];
  model.traverse((part) => {
    if (part instanceof Mesh) {
      shapes.push(cornersOf(part.geometry));
    }
  });
  return shapes;
}

beforeEach(() => {
  files.read.mockClear();
  files.read.mockImplementation((uri) => bytesOf(uri.replace('file:///app/', '')));
});

describe('ModelLoader in an app', () => {
  it.each(['body.glb', 'popcorn.glb'])(
    'unpacks %s into what a web page gets, without WebAssembly',
    async (model) => {
      const onThePage = new GLTFLoader();
      onThePage.setMeshoptDecoder(MeshoptDecoder);

      const [here, there] = await Promise.all([
        load(model),
        onThePage.parseAsync(await bytesOf(model), ''),
      ]);

      const shapes = shapesOf(here.scene);
      expect(shapes).not.toEqual([]);
      expect(shapes).toEqual(shapesOf(there.scene));
    },
  );

  it('reads a model the app keeps no copy of from where it comes', async () => {
    files.keep.mockReturnValueOnce(null);

    const { scene } = await load('popcorn.glb');

    expect(shapesOf(scene)).not.toEqual([]);
    expect(files.read).toHaveBeenCalledExactlyOnceWith('popcorn.glb');
  });

  it('says when the file is not there', async () => {
    files.read.mockRejectedValue(new Error('no such file'));

    await expect(load('body.glb')).rejects.toThrow('no such file');
  });
});
