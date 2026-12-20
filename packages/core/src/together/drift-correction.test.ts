import { describe, expect, it } from 'vitest';
import { driftCorrection } from './drift-correction';

const atSpeed = (driftMs: number, rate = 1) =>
  driftCorrection({ driftMs, rate, sinceSeekMs: Number.POSITIVE_INFINITY });

const jumpOnly = (driftMs: number, sinceSeekMs = Number.POSITIVE_INFINITY) =>
  driftCorrection({ driftMs, rate: null, sinceSeekMs });

describe('driftCorrection on a player that can change rate', () => {
  it('leaves a player 49 ms off alone', () => {
    expect(atSpeed(49)).toEqual({ kind: 'keep' });
  });

  it('slows a player 50 ms ahead in proportion to its drift', () => {
    expect(atSpeed(50)).toEqual({ kind: 'rate', rate: 0.99 });
  });

  it('speeds up a player 50 ms behind', () => {
    expect(atSpeed(-50)).toEqual({ kind: 'rate', rate: 1.01 });
  });

  it('still corrects by rate at 1499 ms, never by more than 5%', () => {
    expect([atSpeed(1499), atSpeed(-1499)]).toEqual([
      { kind: 'rate', rate: 0.95 },
      { kind: 'rate', rate: 1.05 },
    ]);
  });

  it('seeks once the player is more than 1.5 s off either way', () => {
    expect([atSpeed(1501), atSpeed(-1501)]).toEqual([{ kind: 'seek' }, { kind: 'seek' }]);
  });

  it('keeps a running correction going between 20 and 50 ms', () => {
    expect(atSpeed(30, 0.99)).toEqual({ kind: 'rate', rate: 0.994 });
  });

  it('goes back to rate 1 once a correction is under 20 ms', () => {
    expect(atSpeed(19, 0.99)).toEqual({ kind: 'rate', rate: 1 });
  });
});

describe('driftCorrection on a player that can only seek', () => {
  it('tolerates 500 ms', () => {
    expect(jumpOnly(-500)).toEqual({ kind: 'keep' });
  });

  it('seeks past 500 ms', () => {
    expect(jumpOnly(-501)).toEqual({ kind: 'seek' });
  });

  it('seeks at most once every 10 s', () => {
    expect([jumpOnly(2000, 9999), jumpOnly(2000, 10_000)]).toEqual([
      { kind: 'keep' },
      { kind: 'seek' },
    ]);
  });
});
