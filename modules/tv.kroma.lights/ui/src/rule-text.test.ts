import { echoT } from '@kromatv/module-sdk/testing';
import { describe, expect, it } from 'vitest';
import type { Rule } from './api.gen';
import { pairingProblem } from './pairing-problem';
import { eventName, ruleText } from './rule-text';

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

describe('ruleText', () => {
  it('says which scene a rule recalls, and falls back to its id', () => {
    const named = ruleText(echoT, {
      ...RULE,
      scene: 'relax',
      sceneName: 'Relax',
      brightness: null,
    });
    const unnamed = ruleText(echoT, { ...RULE, scene: 'relax', brightness: null });

    expect(named).toBe(
      'lights.ruleScene {"event":"lights.event.started","light":"Salon","seconds":3,"scene":"Relax"}',
    );
    expect(unnamed).toContain('"scene":"relax"');
  });

  it('says a rule at no brightness turns the lights off', () => {
    expect(ruleText(echoT, { ...RULE, brightness: 0 })).toBe(
      'lights.ruleOff {"event":"lights.event.started","light":"Salon","seconds":3}',
    );
  });

  it('names an event it does not know as it came', () => {
    expect(eventName(echoT, 'rewound')).toBe('rewound');
  });
});

describe('pairingProblem', () => {
  it('keeps a known reason and names any other a failure', () => {
    expect(pairingProblem('lights.notABridge')).toBe('lights.notABridge');
    expect(pairingProblem('internal error')).toBe('lights.pairFailed');
  });
});
