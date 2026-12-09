import { describe, expect, it } from 'vitest';
import type { Automation } from './api.gen';
import { automationProblem, changeOf, draftOf, unchanged } from './automation-draft';

const KEPT: Automation = {
  homeAssistantUrl: 'https://hooks.nabu.casa/abc',
  webhookUrl: null,
  mqttBroker: 'mqtt://nas',
  mqttUser: 'kroma',
  mqttPasswordSet: true,
  mqttTopic: null,
  sendTitle: false,
};

describe('the automation draft', () => {
  it('starts from what is kept, with no password shown', () => {
    expect(draftOf(KEPT)).toEqual({
      homeAssistantUrl: 'https://hooks.nabu.casa/abc',
      webhookUrl: '',
      mqttBroker: 'mqtt://nas',
      mqttUser: 'kroma',
      mqttPassword: '',
      mqttTopic: '',
      sendTitle: false,
    });
  });

  it('keeps the password when it is left blank and sends the one typed', () => {
    const draft = draftOf(KEPT);

    expect(changeOf(draft).mqttPassword).toBeNull();
    expect(changeOf({ ...draft, mqttPassword: 'secret' }).mqttPassword).toBe('secret');
  });

  it('is unchanged until a field differs by more than spaces around it', () => {
    const draft = draftOf(KEPT);

    expect(unchanged({ ...draft, mqttUser: ' kroma ' }, KEPT)).toBe(true);
    expect(unchanged({ ...draft, webhookUrl: 'https://example.org/hook' }, KEPT)).toBe(false);
    expect(unchanged({ ...draft, sendTitle: true }, KEPT)).toBe(false);
  });

  it('explains a refused address and falls back for any other failure', () => {
    expect(automationProblem('lights.badBroker')).toBe('lights.badBroker');
    expect(automationProblem('forbidden')).toBe('lights.automationFailed');
  });
});
