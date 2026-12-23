import { describe, expect, it } from 'vitest';
import { PLANS } from './plans';
import { GRACE_SECS, type Licence, limitOf, SLOW_BPS, type Standing, standingOf } from './standing';
import { NOW } from './test-support';

const PLAN = PLANS['plus-home'];
const TERABYTE = 1024 ** 4;

function licence(overrides: Partial<Licence> = {}): Licence {
  return {
    id: 'lic_1',
    plan: 'plus-home',
    paidUntil: NOW + 1,
    server: 'server',
    name: null,
    domain: null,
    place: null,
    ledTo: 'de',
    times: null,
    cameFrom: null,
    movedAt: 0,
    hold: null,
    note: null,
    customer: null,
    subscription: null,
    renews: false,
    createdAt: NOW,
    ...overrides,
  };
}

const quiet = { usedBytes: 0, now: NOW };

describe('where a licence stands', () => {
  it('goes at the speed of its plan', () => {
    expect(standingOf(licence(), quiet)).toEqual({ state: 'active', bps: PLAN.bps });
  });

  it('is slowed from the byte that fills the month', () => {
    const spent = { usedBytes: TERABYTE, now: NOW };

    expect(standingOf(licence(), { usedBytes: TERABYTE - 1, now: NOW }).state).toBe('active');
    expect(standingOf(licence(), spent)).toEqual({ state: 'slowed', bps: SLOW_BPS, why: 'volume' });
  });

  it('goes on through the grace days of a late renewal, then ends', () => {
    const lastGraceSecond = licence({ paidUntil: NOW - GRACE_SECS + 1, renews: true });
    const over = licence({ paidUntil: NOW - GRACE_SECS, renews: true });

    expect(standingOf(lastGraceSecond, quiet).state).toBe('active');
    expect(standingOf(over, quiet)).toEqual({ state: 'ended' });
  });

  it('ends on its last day when nothing renews it', () => {
    const lastSecond = licence({ paidUntil: NOW + 1 });
    const over = licence({ paidUntil: NOW });

    expect(standingOf(lastSecond, quiet).state).toBe('active');
    expect(standingOf(over, quiet)).toEqual({ state: 'ended' });
  });

  it('never ends, slows or counts when it was given for life', () => {
    const forLife = licence({ plan: 'unlimited', paidUntil: null });

    expect(standingOf(forLife, { usedBytes: 100 * TERABYTE, now: 2 * NOW })).toEqual({
      state: 'active',
      bps: null,
    });
  });

  it('is slowed or blocked by the operator, who says why', () => {
    const slowed = licence({ hold: { kind: 'slowed', bps: 1_000_000, reason: 'resold' } });
    const blocked = licence({ hold: { kind: 'blocked', reason: 'resold' }, paidUntil: 0 });

    expect(standingOf(slowed, quiet)).toEqual({
      state: 'slowed',
      bps: 1_000_000,
      why: 'operator',
      reason: 'resold',
    });
    expect(standingOf(blocked, quiet)).toEqual({ state: 'blocked', reason: 'resold' });
  });

  it('ends even while the operator slows it', () => {
    const slowed = licence({ hold: { kind: 'slowed', bps: 1, reason: '' }, paidUntil: 0 });

    expect(standingOf(slowed, quiet)).toEqual({ state: 'ended' });
  });
});

describe('what a relay is told', () => {
  it('is a speed and never the reason for it', () => {
    const slowed: Standing = { state: 'slowed', bps: 5, why: 'operator', reason: 'resold' };

    expect(limitOf('lic_1', slowed)).toEqual({ lic: 'lic_1', bps: 5, blocked: false });
    expect(limitOf('lic_1', { state: 'active', bps: null })).toEqual({
      lic: 'lic_1',
      bps: null,
      blocked: false,
    });
  });

  it.each([null, { state: 'ended' }, { state: 'blocked', reason: 'resold' }] as const)(
    'is to carry nothing for %o',
    (standing) => {
      expect(limitOf('lic_1', standing)).toEqual({ lic: 'lic_1', bps: 0, blocked: true });
    },
  );
});
