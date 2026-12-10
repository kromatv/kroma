import type { useT } from '@kromatv/module-sdk';
import type { IconName } from '@kromatv/ui/kit';
import type { Rule } from './api.gen';

type Translate = ReturnType<typeof useT>;

export const EVENTS = ['started', 'paused', 'resumed', 'credits', 'ended', 'stopped'] as const;

export type ViewingEvent = (typeof EVENTS)[number];

const MOMENTS = {
  started: { label: 'lights.moment.started', icon: 'player-play' },
  paused: { label: 'lights.moment.paused', icon: 'player-pause' },
  resumed: { label: 'lights.moment.resumed', icon: 'player-skip-forward' },
  credits: { label: 'lights.moment.credits', icon: 'list-details' },
  ended: { label: 'lights.moment.ended', icon: 'flag' },
  stopped: { label: 'lights.moment.stopped', icon: 'player-stop' },
} as const satisfies Record<ViewingEvent, { label: string; icon: IconName }>;

/** The moment of a viewing a rule waits for, as the page names it. */
export function momentName(t: Translate, event: ViewingEvent): string {
  return t(MOMENTS[event].label);
}

/** The glyph of a moment of a viewing. */
export function momentIcon(event: ViewingEvent): IconName {
  return MOMENTS[event].icon;
}

/** What a rule does to its lights in a few words: a scene, a brightness or
 *  off, and how slowly. */
export function effectText(t: Translate, rule: Rule): string {
  const said = { light: rule.lightName, seconds: rule.seconds };
  if (rule.scene) {
    return t('lights.effect.scene', { ...said, scene: rule.sceneName ?? rule.scene });
  }
  if (!rule.brightness) {
    return t('lights.effect.off', said);
  }
  return t('lights.effect.dim', { ...said, brightness: rule.brightness });
}
