import { describe, expect, it } from 'vitest';
import { MOODS } from '../feeling/moods';
import { Actor } from './actor';
import { MOVES } from './moves';

function blinksOf(actor: Actor): boolean[] {
  return Array.from({ length: 120 }, () => actor.step(1 / 30).pose.eyes < 0.5);
}

describe('Actor', () => {
  it('shows the mood it starts with', () => {
    const actor = new Actor('sad', 'breathe');

    const { feeling } = actor.step(0);

    expect(feeling.tear).toBe(1);
    expect(feeling.smile).toBe(MOODS.sad.smile);
  });

  it('moves from one mood into the next', () => {
    const actor = new Actor('calm', 'breathe');
    actor.step(0.1);

    actor.play('love', 'breathe');
    const before = actor.step(0).feeling.heart;
    const between = actor.step(0.175).feeling.heart;
    const after = actor.step(0.175).feeling.heart;

    expect(before).toBe(0);
    expect(between).toBeCloseTo(0.5, 5);
    expect(after).toBe(1);
  });

  it('starts a new move from where the body is', () => {
    const actor = new Actor('joy', 'cheer');
    const last = actor.step(0.3).pose;

    actor.play('joy', 'wave');
    const first = actor.step(0).pose;

    expect(first.rise).toBeCloseTo(last.rise ?? Number.NaN, 5);
    expect(first.aims.armR).toEqual(last.aims.armR);
  });

  it('plays a new move from its beginning', () => {
    const actor = new Actor('joy', 'breathe');
    actor.step(0.7);

    actor.play('joy', 'dance');
    const { pose } = actor.step(0.35);

    expect(pose.tilt).toBeCloseTo(MOVES.dance.pose(0.35).tilt ?? Number.NaN, 5);
  });

  it('starts at the beginning of its move, in that move already', () => {
    const actor = new Actor('joy', 'dance');

    const { pose } = actor.step(0.1);

    expect(pose.tilt).toBeCloseTo(MOVES.dance.pose(0.1).tilt ?? Number.NaN, 5);
  });

  it('can be some seconds into its first move, so that two of them do not blink as one', () => {
    const [one, other] = [new Actor('joy', 'breathe'), new Actor('joy', 'breathe', 1.7)];

    const [first, second] = [blinksOf(one), blinksOf(other)];

    expect(first).toContain(true);
    expect(second).toContain(true);
    expect(first.some((isShut, index) => isShut && second[index])).toBe(false);
  });

  it('goes on when it is told what it already does', () => {
    const actor = new Actor('joy', 'dance');
    actor.step(0.1);

    actor.play('joy', 'dance');
    const { pose } = actor.step(0.1);

    expect(pose.tilt).toBeCloseTo(MOVES.dance.pose(0.2).tilt ?? Number.NaN, 5);
  });

  it('keeps the time of a move when only the mood changes', () => {
    const [changed, same] = [new Actor('joy', 'dance'), new Actor('joy', 'dance')];
    changed.step(0.4);
    same.step(0.4);

    changed.play('laugh', 'dance');
    const { pose } = changed.step(0.35);

    expect(pose.tilt).toBeCloseTo(same.step(0.35).pose.tilt ?? Number.NaN, 5);
  });

  it('does not open closed eyes to blink', () => {
    const actor = new Actor('sleepy', 'breathe');

    const { feeling } = actor.step(1);

    expect(feeling.open).toEqual([0, 0]);
  });

  it('blinks', () => {
    const actor = new Actor('calm', 'breathe');

    const { feeling } = actor.step(2);

    expect(feeling.open).toEqual([0, 0]);
  });

  it('starts its move again when it is over', () => {
    const [long, short] = [new Actor('joy', 'wave'), new Actor('joy', 'wave')];

    const turned = long.step(3.25).pose.tilt;

    expect(turned).toBeCloseTo(short.step(0.25).pose.tilt ?? Number.NaN, 5);
  });
});
