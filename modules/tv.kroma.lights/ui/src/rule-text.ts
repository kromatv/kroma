import type { useT } from '@kromatv/module-sdk';
import type { Rule } from './api.gen';

type Translate = ReturnType<typeof useT>;

export const EVENTS = ['started', 'paused', 'resumed', 'credits', 'ended', 'stopped'] as const;

export type ViewingEvent = (typeof EVENTS)[number];

const EVENT_LABEL = {
  started: 'lights.event.started',
  paused: 'lights.event.paused',
  resumed: 'lights.event.resumed',
  credits: 'lights.event.credits',
  ended: 'lights.event.ended',
  stopped: 'lights.event.stopped',
} as const satisfies Record<ViewingEvent, string>;

/** The name of an event a rule waits for, as the page shows it. */
export function eventName(t: Translate, event: string): string {
  const known = EVENTS.find((one) => one === event);
  return known ? t(EVENT_LABEL[known]) : event;
}

/** A rule in one line: when, which lights, what they do and how slowly. */
export function ruleText(t: Translate, rule: Rule): string {
  const said = { event: eventName(t, rule.event), light: rule.lightName, seconds: rule.seconds };
  if (rule.scene) {
    return t('lights.ruleScene', { ...said, scene: rule.sceneName ?? rule.scene });
  }
  if (!rule.brightness) {
    return t('lights.ruleOff', said);
  }
  return t('lights.ruleDim', { ...said, brightness: rule.brightness });
}
