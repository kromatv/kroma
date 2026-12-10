import { echoT } from '@kromatv/module-sdk/testing';
import { describe, expect, it } from 'vitest';
import type { Rule } from './api.gen';
import { pairingProblem } from './pairing-problem';
import { effectText, EVENTS, momentIcon, momentName } from './rule-text';

const RULE: Rule = {
  id: 1,
  room: 'Salon',
  event: 'started',
  light: 'salon-light',
  lightName: 'Salon',
  scene: null,
  sceneName: null,
  brightness: 10,
  seconds: 3,
};

describe('effectText', () => {
  it('says how bright a rule leaves the lights', () => {
    expect(effectText(echoT, RULE)).toBe(
      'lights.effect.dim {"light":"Salon","seconds":3,"brightness":10}',
    );
  });

  it('says which scene a rule recalls, and falls back to its id', () => {
    const named = effectText(echoT, {
      ...RULE,
      scene: 'relax',
      sceneName: 'Relax',
      brightness: null,
    });
    const unnamed = effectText(echoT, { ...RULE, scene: 'relax', brightness: null });

    expect(named).toBe('lights.effect.scene {"light":"Salon","seconds":3,"scene":"Relax"}');
    expect(unnamed).toContain('"scene":"relax"');
  });

  it('says a rule at no brightness turns the lights off', () => {
    expect(effectText(echoT, { ...RULE, brightness: 0 })).toBe(
      'lights.effect.off {"light":"Salon","seconds":3}',
    );
  });
});

describe('momentName', () => {
  it('names every moment of a viewing with its own key and glyph', () => {
    const names = EVENTS.map((event) => momentName(echoT, event));
    const icons = new Set(EVENTS.map(momentIcon));

    expect(names).toEqual(EVENTS.map((event) => `lights.moment.${event}`));
    expect(icons.size).toBe(EVENTS.length);
  });
});

describe('pairingProblem', () => {
  it('keeps a known reason and names any other a failure', () => {
    expect(pairingProblem('lights.notABridge')).toBe('lights.notABridge');
    expect(pairingProblem('internal error')).toBe('lights.pairFailed');
  });
});
