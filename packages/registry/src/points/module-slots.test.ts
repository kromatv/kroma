import { describe, expect, it } from 'vitest';
import { contract } from './contract.fixture.ts';
import type { PointsFile } from './file.ts';
import { slotLookup, slotPropsType } from './module-slots.ts';

const DEFINER = 'tv.acme.engines';

const pins = (): Map<string, PointsFile> => new Map([[DEFINER, contract()]]);

describe('slotLookup', () => {
  it('gives a slot the pinned contract opens the kind it says', () => {
    const lookup = slotLookup(pins(), 'tv.acme.qbit');

    expect(lookup(`${DEFINER}/client.settings`)).toEqual({ kind: 'panel' });
  });

  it('asks for the contract of a definer the module has not pinned', () => {
    const lookup = slotLookup(pins(), 'tv.acme.qbit');

    expect(lookup('tv.acme.other/client.settings')).toEqual({
      problem:
        'ui: "tv.acme.other/client.settings": no points/tv.acme.other.json, the contract that opens it; run `kroma point add tv.acme.other`',
    });
  });

  it("names a slot that neither the pinned contract nor the module's own opens", () => {
    const lookup = slotLookup(pins(), 'tv.acme.qbit');

    expect(lookup(`${DEFINER}/client.extra`)).toEqual({
      problem: `ui: "${DEFINER}/client.extra": points/${DEFINER}.json opens no slot client.extra`,
    });
    expect(lookup('tv.acme.qbit/own')).toEqual({
      problem: 'ui: "tv.acme.qbit/own": points/tv.acme.qbit.json opens no slot own',
    });
  });
});

describe('slotPropsType', () => {
  it('writes the props a slot hands each component from the pinned contract', () => {
    expect(slotPropsType(pins(), `${DEFINER}/client.settings`)).toContain('clientId: string;');
  });

  it('has nothing for a slot no pinned contract opens', () => {
    expect(slotPropsType(pins(), `${DEFINER}/client.extra`)).toBeNull();
    expect(slotPropsType(pins(), 'tv.acme.other/client.settings')).toBeNull();
  });
});
