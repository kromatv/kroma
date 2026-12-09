import type { Automation, NewAutomation } from './api.gen';

/** What the automation form holds while it is being typed: every address as
 *  typed, and the password typed this time, blank to keep the one kept. */
export interface AutomationDraft {
  homeAssistantUrl: string;
  webhookUrl: string;
  mqttBroker: string;
  mqttUser: string;
  mqttPassword: string;
  mqttTopic: string;
  sendTitle: boolean;
}

const TEXTS = [
  'homeAssistantUrl',
  'webhookUrl',
  'mqttBroker',
  'mqttUser',
  'mqttPassword',
  'mqttTopic',
] as const;

const PROBLEMS = ['lights.badUrl', 'lights.localAddress', 'lights.badBroker'] as const;

type Problem = (typeof PROBLEMS)[number] | 'lights.automationFailed';

export function draftOf(kept: Automation): AutomationDraft {
  return {
    homeAssistantUrl: kept.homeAssistantUrl ?? '',
    webhookUrl: kept.webhookUrl ?? '',
    mqttBroker: kept.mqttBroker ?? '',
    mqttUser: kept.mqttUser ?? '',
    mqttPassword: '',
    mqttTopic: kept.mqttTopic ?? '',
    sendTitle: kept.sendTitle,
  };
}

/** What saving `draft` sends: a blank password keeps the one kept. */
export function changeOf(draft: AutomationDraft): NewAutomation {
  return {
    homeAssistantUrl: draft.homeAssistantUrl,
    webhookUrl: draft.webhookUrl,
    mqttBroker: draft.mqttBroker,
    mqttUser: draft.mqttUser,
    mqttPassword: draft.mqttPassword === '' ? null : draft.mqttPassword,
    mqttTopic: draft.mqttTopic,
    sendTitle: draft.sendTitle,
  };
}

export function unchanged(draft: AutomationDraft, kept: Automation): boolean {
  const was = draftOf(kept);
  return (
    draft.sendTitle === was.sendTitle &&
    TEXTS.every((field) => draft[field].trim() === was[field].trim())
  );
}

export function automationProblem(error: string): Problem {
  return PROBLEMS.find((problem) => problem === error) ?? 'lights.automationFailed';
}
