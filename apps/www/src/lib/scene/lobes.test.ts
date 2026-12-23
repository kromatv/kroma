import { DataTexture, DataUtils, UniformsLib } from 'three';
import { describe, expect, it } from 'vitest';
import { readLobes } from './lobes';

const tableOf = (name: string): DataTexture => {
  const table = Reflect.get(UniformsLib, name);
  return table instanceof DataTexture ? table : expect.unreachable(`${name} is not there`);
};

describe('readLobes', () => {
  it('gives three.js both of its tables, 16 to a side', () => {
    readLobes();

    for (const name of ['LTC_FLOAT_1', 'LTC_FLOAT_2', 'LTC_HALF_1', 'LTC_HALF_2']) {
      expect(tableOf(name).image).toMatchObject({ width: 16, height: 16 });
      expect(tableOf(name).image.data).toHaveLength(16 * 16 * 4);
    }
  });

  it('knows a rough surface seen from the front as one that spreads light evenly', () => {
    readLobes();

    const { data } = tableOf('LTC_HALF_1').image;
    const rough = Array.from(data?.slice(15 * 4, 16 * 4) ?? [], (half) =>
      DataUtils.fromHalfFloat(half),
    );

    expect(rough).toEqual([1, 0, 0, 1].map((one) => expect.closeTo(one, 0)));
  });

  it('reads them once', () => {
    readLobes();
    const table = tableOf('LTC_HALF_1');

    readLobes();

    expect(tableOf('LTC_HALF_1')).toBe(table);
  });
});
