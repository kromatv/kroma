import { Mesh, ShaderMaterial, type Uniform } from 'three';
import { describe, expect, it } from 'vitest';
import { Cables } from './cables';
import { Halos } from './halo';
import type { Spot } from './plan';
import { MOST_PARCELS } from './stream';
import { streamsOf } from './streams';

const LANTERN: Spot = [1, 2, 3];

function cablesOf() {
  const streams = streamsOf('wide');
  const cables = new Cables(streams, LANTERN);
  const halos = cables.children.find((child) => child instanceof Halos);
  const lines = cables.children
    .filter((child) => child instanceof Mesh)
    .map(({ material }) => material)
    .filter((material) => material instanceof ShaderMaterial);
  return { streams, cables, halos, lines };
}

function valueOf(material: ShaderMaterial | undefined, name: string): Uniform['value'] {
  return material?.uniforms[name]?.value;
}

function numbersOf(halos: Halos | undefined, name: string): number[] {
  return Array.from(halos?.geometry.getAttribute(name).array ?? []);
}

describe('Cables', () => {
  it('draws a cable to every screen, and a thread of light with its glow to the phone', () => {
    const { lines } = cablesOf();

    const isLight = lines.map(({ transparent }) => transparent);
    const soft = lines.map((line) => valueOf(line, 'uSoft'));

    expect(isLight).toEqual([false, false, false, false, true, true]);
    expect(lines.map(({ depthWrite }) => depthWrite)).toEqual(isLight.map((light) => !light));
    expect(soft).toEqual([0, 0, 0, 0, 1, 0]);
  });

  it('starts the thread of light where the cable to the phone ends', () => {
    const { streams, lines } = cablesOf();
    const starts = lines.map((line) => valueOf(line, 'uStart'));
    const lengths = lines.map((line) => valueOf(line, 'uLong'));

    const [onTheWall, glow, thread] = lengths.slice(3);

    expect(starts.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(starts[4]).toBeCloseTo(onTheWall, 2);
    expect(starts[5]).toBe(starts[4]);
    expect(starts[4] + glow).toBeCloseTo(streams[3]?.long ?? 0, 5);
    expect(thread).toBe(glow);
  });

  it('runs the light of every stream through its own cables', () => {
    const { streams, cables, lines } = cablesOf();
    streams.forEach((stream, index) => stream.step(index + 1));

    cables.step(700);

    const seen = lines.map((line) => valueOf(line, 'uTravelled'));
    const [television, tablet, laptop, phone] = streams.map(({ travelled }) => travelled.value);
    expect(seen).toEqual([television, tablet, laptop, phone, phone, phone]);
  });
});

describe('Halos', () => {
  it('puts a light around every parcel, and a larger one around the lantern', () => {
    const { streams, cables, halos } = cablesOf();
    streams.forEach((stream) => stream.step(3));

    cables.step(700);

    const parcels = numbersOf(halos, 'parcel');
    const wide = numbersOf(halos, 'wide');
    const second = 4 * MOST_PARCELS;
    expect(parcels).toHaveLength(4 * (4 * MOST_PARCELS + 1));
    expect(parcels.slice(second, second + 4)).toEqual(
      streams[1]?.parcels[0]?.toArray().map(Math.fround),
    );
    expect(parcels.slice(-4)).toEqual([1, 2, 3, Math.fround(0.42)]);
    expect(wide.at(-1)).toBeCloseTo(1.1, 5);
    expect(wide[0]).toBeCloseTo(0.42, 5);
    expect(valueOf(halos?.material, 'uTall')).toBe(700);
  });
});
