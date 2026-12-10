import { describe, expect, it } from 'vitest';
import type { HueGroup, Rule } from './api.gen';
import { blankDraft, draftOf, effectOf, type Moment, ruleOf } from './moment-draft';

const GROUP: HueGroup = {
  id: 'g1',
  name: 'Salon',
  scenes: [
    { id: 's1', name: 'Relax' },
    { id: 's2', name: 'Cinema' },
  ],
};

const MOMENT: Moment = { room: 'Salon', group: GROUP, event: 'paused' };

const RULE: Rule = {
  id: 1,
  room: 'Salon',
  event: 'paused',
  light: 'g1',
  lightName: 'Salon',
  brightness: 40,
  seconds: 1,
};

describe('blankDraft', () => {
  it('starts dimmed to a fifth over three seconds with the first scene ready', () => {
    expect(blankDraft(GROUP)).toEqual({ effect: 'dim', brightness: 20, scene: 's1', seconds: 3 });
    expect(blankDraft({ ...GROUP, scenes: [] }).scene).toBe('');
  });
});

describe('draftOf', () => {
  it('starts from what the moment already does', () => {
    expect(draftOf(RULE, GROUP)).toEqual({
      effect: 'dim',
      brightness: 40,
      scene: 's1',
      seconds: 1,
    });
  });

  it('reads a scene and lights turned off back into their effect', () => {
    const scene = draftOf({ ...RULE, scene: 's2', brightness: null }, GROUP);
    const off = draftOf({ ...RULE, brightness: 0 }, GROUP);

    expect(scene).toMatchObject({ effect: 'scene', scene: 's2', brightness: 20 });
    expect(off).toMatchObject({ effect: 'off', brightness: 20 });
  });

  it('starts blank for a moment with no rule', () => {
    expect(draftOf(undefined, GROUP)).toEqual(blankDraft(GROUP));
  });
});

describe('effectOf', () => {
  it('knows the three effects and nothing else', () => {
    expect(effectOf('scene')).toBe('scene');
    expect(effectOf('flash')).toBeUndefined();
  });
});

describe('ruleOf', () => {
  it('keeps the brightness of a dimmed moment', () => {
    expect(ruleOf({ effect: 'dim', brightness: 15, scene: 's1', seconds: 3 }, MOMENT)).toEqual({
      room: 'Salon',
      event: 'paused',
      light: 'g1',
      lightName: 'Salon',
      scene: null,
      sceneName: null,
      brightness: 15,
      seconds: 3,
    });
  });

  it('recalls a scene by id and name, with no brightness', () => {
    const rule = ruleOf({ effect: 'scene', brightness: 15, scene: 's2', seconds: 0 }, MOMENT);

    expect(rule).toMatchObject({ scene: 's2', sceneName: 'Cinema', brightness: null, seconds: 0 });
  });

  it('turns the lights off at no brightness', () => {
    const rule = ruleOf({ effect: 'off', brightness: 15, scene: 's1', seconds: 10 }, MOMENT);

    expect(rule).toMatchObject({ scene: null, brightness: 0, seconds: 10 });
  });
});
