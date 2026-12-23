import { BEAT, HOLD, handAfterThrow } from './juggle';
import type { Direction } from './pose';
import { smooth } from './time';

/** How many are juggled at the same time. */
const JUGGLED = 3;

/** The one that comes in takes over from the one that has been thrown this many times. */
const THROWS = 3;

/** Beats between one that comes in and the next. */
const COMES_EVERY = 4;

/** Beats to come from where it waits, or to go back there. */
const JOURNEY = 3;

const HELD = HOLD / BEAT;
const AWAY_AFTER = JUGGLED * THROWS;
const FLIGHT = JUGGLED * BEAT - HOLD;
const PEAK = 0.6;
const HOP = 0.5;

/** From a hand up to the middle of what it holds. */
const OVER_THE_HAND = 0.115;
const BEFORE_THE_HAND = 0.06;

/** Metres: right, up, and towards the reader. */
export type Place = Direction;

/** One of the things that are juggled. */
export interface Turn {
  item: number;
  count: number;
  /** Where it is while the others are juggled. */
  waits: Place;
}

export interface Tossed {
  at: Place;
  /** How far it has turned round itself, from 0 to 1. */
  turn: number;
  juggled: boolean;
}

function modulo(value: number, by: number): number {
  return ((value % by) + by) % by;
}

function between(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/** In the hand that throws at this beat, `since` seconds after the throw. The left hand has the
 *  even beats. */
function inHand(beat: number, since: number): Place {
  const [x, y, z] = handAfterThrow(modulo(since, 2 * BEAT));
  return [modulo(beat, 2) === 0 ? x : -x, y + OVER_THE_HAND, z + BEFORE_THE_HAND];
}

function thrown(beat: number, since: number): Tossed {
  const next = beat + JUGGLED;
  if (since >= FLIGHT) {
    return { at: inHand(next, since - JUGGLED * BEAT), turn: 0, juggled: true };
  }
  const from = inHand(beat, 0);
  const to = inHand(next, -HOLD);
  const share = since / FLIGHT;
  const aside = 0.055 * Math.sin(Math.PI * share) * Math.sign(from[0]);
  const at = [
    between(from[0], to[0], share),
    between(from[1], to[1], share) + 4 * PEAK * share * (1 - share),
    from[2] + aside,
  ] as const;
  return { at, turn: smooth(share), juggled: true };
}

function onItsWay(from: Place, to: Place, share: number): Place {
  const along = smooth(share);
  return [
    between(from[0], to[0], along),
    between(from[1], to[1], along) + 4 * HOP * share * (1 - share),
    between(from[2], to[2], along),
  ];
}

function takingTurns({ item, count, waits }: Turn, beats: number): Tossed {
  const lead = JOURNEY + HELD;
  const first = COMES_EVERY * item;
  const since = modulo(beats - first + lead, COMES_EVERY * count) - lead;
  const start = Math.round(beats - since);
  if (since < -HELD) {
    const share = (since + lead) / JOURNEY;
    const at = onItsWay(waits, inHand(start, -HOLD), share);
    return { at, turn: smooth(share), juggled: share > 0.5 };
  }
  if (since < 0) {
    return { at: inHand(start, since * BEAT), turn: 0, juggled: true };
  }
  if (since < AWAY_AFTER) {
    return thrown(start + JUGGLED * Math.floor(since / JUGGLED), modulo(since, JUGGLED) * BEAT);
  }
  const share = Math.min(1, (since - AWAY_AFTER) / JOURNEY);
  const at = onItsWay(inHand(start + AWAY_AFTER, 0), waits, share);
  return { at, turn: smooth(share), juggled: share < 0.5 };
}

/** Where a thing is, `seconds` into the juggling. Up to three are thrown from hand to hand. When
 *  there are more, each comes in, is thrown three times, and goes back to where it waits. */
export function toss(turn: Turn, seconds: number): Tossed {
  const beats = seconds / BEAT;
  if (turn.count > JUGGLED) {
    return takingTurns(turn, beats);
  }
  const since = modulo(beats - turn.item, JUGGLED);
  return thrown(Math.round(beats - since), since * BEAT);
}
