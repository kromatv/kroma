import { UserId } from '@kromatv/client/accounts';
import { Watcher } from '@kromatv/client/together';
import type { RoomEntry } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { timelineRows } from '#app/features/together/room/timeline-rows';

const ANA = Watcher.parse({ userId: 'u-ana', name: 'Ana' });
const MAX = Watcher.parse({ userId: 'u-max', name: 'Max' });

const VIEWER = UserId.parse('u-max');

const MINUTE = 60_000;

const said = (id: number, by: Watcher, atMs = id): RoomEntry => ({
  kind: 'message',
  id,
  by,
  text: `line ${id}`,
  atMs,
});

const kinds = (entries: RoomEntry[]) => timelineRows(entries, VIEWER).map(({ kind }) => kind);

describe('the rows of a room conversation', () => {
  it('opens with the time of the first thing said', () => {
    expect(timelineRows([said(1, ANA, 5)], VIEWER)[0]).toEqual({ kind: 'time', id: 't1', atMs: 5 });
  });

  it('groups the messages one person wrote in a row into one run', () => {
    const rows = timelineRows([said(1, ANA), said(2, ANA)], VIEWER);

    expect(rows[1]).toMatchObject({ kind: 'run', id: 'm1', by: ANA, mine: false });
    expect(rows[1]?.kind === 'run' && rows[1].messages.map(({ id }) => id)).toEqual([1, 2]);
  });

  it('starts a new run when someone else writes', () => {
    expect(kinds([said(1, ANA), said(2, MAX), said(3, ANA)])).toEqual([
      'time',
      'run',
      'run',
      'run',
    ]);
  });

  it('marks the run the viewer wrote as theirs', () => {
    expect(timelineRows([said(1, MAX)], VIEWER)[1]).toMatchObject({ kind: 'run', mine: true });
  });

  it('says the time again after ten minutes of quiet, and starts a new run', () => {
    const entries = [said(1, ANA, 0), said(2, ANA, 10 * MINUTE)];

    expect(kinds(entries)).toEqual(['time', 'run', 'time', 'run']);
  });

  it('says no time between messages less than ten minutes apart', () => {
    const entries = [said(1, ANA, 0), said(2, ANA, 10 * MINUTE - 1)];

    expect(kinds(entries)).toEqual(['time', 'run']);
  });

  it('puts what someone did between the runs', () => {
    const entries: RoomEntry[] = [
      said(1, ANA),
      { kind: 'change', id: 2, by: ANA, move: 'pause', positionMs: 0, atMs: 2 },
      said(3, ANA),
    ];

    expect(timelineRows(entries, VIEWER).map(({ id }) => id)).toEqual(['t1', 'm1', 'c2', 'm3']);
  });

  it('gives a reaction no row and keeps the run around it whole', () => {
    const entries: RoomEntry[] = [
      said(1, ANA),
      { kind: 'reaction', id: 2, by: ANA, reaction: 'fire', atMs: 2 },
      said(3, ANA),
    ];

    expect(timelineRows(entries, VIEWER).map(({ id }) => id)).toEqual(['t1', 'm1']);
  });

  it('has no rows when only reactions came', () => {
    const entries: RoomEntry[] = [{ kind: 'reaction', id: 1, by: ANA, reaction: 'fire', atMs: 0 }];

    expect(timelineRows(entries, VIEWER)).toEqual([]);
  });

  it('has no rows before anything is said', () => {
    expect(timelineRows([], null)).toEqual([]);
  });
});
