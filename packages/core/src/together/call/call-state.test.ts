import { describe, expect, it } from 'vitest';
import { ANA, ME, member, roomOf } from './call.fixture';
import { CLOSED_CALL, facedIn, heardIn, hushedIn } from './call-state';

const FACE = { id: 'face' };

describe('who is heard', () => {
  it('marks and unmarks someone', () => {
    const heard = heardIn(CLOSED_CALL, ANA, { speaking: true });
    const both = heardIn(heard, ME, { speaking: true });

    expect([...both.speaking]).toEqual([ANA, ME]);
    expect([...heardIn(both, ANA, { speaking: false }).speaking]).toEqual([ME]);
  });

  it('keeps the same state when nothing changed', () => {
    const heard = heardIn(CLOSED_CALL, ANA, { speaking: true });

    expect(heardIn(CLOSED_CALL, ANA, { speaking: false })).toBe(CLOSED_CALL);
    expect(heardIn(heard, ANA, { speaking: true })).toBe(heard);
  });

  it('drops whoever turned their microphone off', () => {
    const heard = heardIn(CLOSED_CALL, ANA, { speaking: true });

    expect([...hushedIn(heard, roomOf([member(ANA)])).speaking]).toEqual([]);
    expect(hushedIn(heard, roomOf([member(ANA, 'tana')]))).toBe(heard);
  });
});

describe('whose face shows', () => {
  it('puts a face under its person, and takes it away', () => {
    const seen = facedIn(CLOSED_CALL, ANA, FACE);

    expect([...seen.faces]).toEqual([[ANA, FACE]]);
    expect(facedIn(seen, ANA, null).faces.size).toBe(0);
    expect(CLOSED_CALL.faces.size).toBe(0);
  });

  it('takes the picture of a new connection in place of the old one', () => {
    const seen = facedIn(CLOSED_CALL, ANA, FACE);

    expect(facedIn(seen, ANA, { id: 'newer' }).faces.get(ANA)).toEqual({ id: 'newer' });
  });

  it('keeps the same state when nothing changed', () => {
    const seen = facedIn(CLOSED_CALL, ANA, FACE);

    expect(facedIn(CLOSED_CALL, ANA, null)).toBe(CLOSED_CALL);
    expect(facedIn(seen, ANA, FACE)).toBe(seen);
  });
});
