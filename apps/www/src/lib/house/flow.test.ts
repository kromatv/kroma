import { describe, expect, it } from 'vitest';
import { parcelsOn } from './flow';

describe('parcelsOn', () => {
  it('sends one parcel after the other, as far apart as each other', () => {
    const parcels = parcelsOn(5, 5.4);

    expect(parcels.map(({ along }) => Number(along.toFixed(2)))).toEqual([0.9, 2.4, 3.9]);
  });

  it('lets each of them appear at the server and go out at the screen', () => {
    const [first] = parcelsOn(5, 0.07);
    const last = parcelsOn(5, 0.43).at(-1);

    expect(first?.light).toBeCloseTo(0.2);
    expect(last?.along).toBeCloseTo(4.93);
    expect(last?.light).toBeCloseTo(0.2);
  });
});
