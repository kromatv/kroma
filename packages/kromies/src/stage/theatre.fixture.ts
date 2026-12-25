import { createRoot, extend, type RootState } from '@react-three/fiber';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, vi } from 'vitest';
import { unpacked } from './unpacked';

const NOTHING = () => undefined;

/** Milliseconds that a busy computer may need to unpack the model and plant its hairs. */
const PATIENCE = 10_000;

let loads = { started: 0, ended: 0 };

const BODY = join(import.meta.dirname, '../assets/body.glb');

/** Answers the body with the real model, and every other one with a box of its name. */
export function modelsFromDisk(): void {
  const mine = { started: 0, ended: 0 };
  loads = mine;
  const file = readFileSync(BODY);
  const bytes = new ArrayBuffer(file.byteLength);
  new Uint8Array(bytes).set(file);
  const loader = new GLTFLoader();
  unpacked(loader);
  vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation(function load(src, onLoad) {
    mine.started += 1;
    const answer = (body: GLTF) => {
      if (!src.includes('body')) {
        body.scene = new Group().add(new Mesh(new BoxGeometry(0.1, 0.1, 0.1)));
        body.scene.name = src;
      }
      onLoad(body);
      mine.ended += 1;
    };
    loader.parse(bytes, '', answer, () => expect.unreachable('the model does not load'));
  });
}

async function loaded(): Promise<void> {
  const { ended } = loads;
  const none = () => expect(loads.ended).toBe(loads.started);
  await act(() => vi.waitFor(none, { timeout: PATIENCE }));
  if (loads.ended !== ended) {
    await loaded();
  }
}

/** Puts parts on a stage that draws nothing, and lets a test move its clock. */
export async function perform(parts: ReactNode) {
  extend({ Group, InstancedMesh, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const domElement = document.createElement('canvas');
  const gl = { domElement, render: NOTHING, setSize: NOTHING, setPixelRatio: NOTHING };
  const root = createRoot(domElement);
  await root.configure({
    frameloop: 'never',
    gl,
    size: { width: 400, height: 400, top: 0, left: 0 },
  });
  const show = async (next: ReactNode): Promise<RootState> => {
    const store = await act(() => Promise.resolve(root.render(next)));
    return store.getState();
  };
  const state = await show(parts);
  await loaded();
  expect(state.scene.children).not.toEqual([]);
  return {
    state,
    show,
    wait: (seconds: number) => act(() => Promise.resolve(state.advance(seconds))),
  };
}
