import { readdir, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import type { Level } from '../skin/levels';

interface Gltf {
  meshes: { primitives: { indices: number; extras: { levels: Level[] } }[] }[];
  accessors: { count: number }[];
}

const FOLDER = new URL('.', import.meta.url);

const MODELS = (await readdir(FOLDER)).filter((file) => file.endsWith('.glb'));

/** A `.glb` starts with its header, 20 bytes, and then what is in it. */
async function contentsOf(model: string): Promise<Gltf> {
  const file = await readFile(new URL(model, FOLDER));
  return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
}

describe('the models', () => {
  it.each(MODELS)('%s holds lighter meshes of itself, each one farther off', async (model) => {
    const { meshes, accessors } = await contentsOf(model);

    for (const { indices, extras } of meshes.flatMap(({ primitives }) => primitives)) {
      const counts = extras.levels.map(({ count }) => count);
      const errors = extras.levels.map(({ error }) => error);
      expect(counts.reduce((sum, count) => sum + count, 0)).toBe(accessors[indices]?.count);
      expect(counts).toEqual([...counts].sort((one, other) => other - one));
      expect(errors).toEqual([...errors].sort((one, other) => one - other));
    }
  });
});
