import type { HueGroup, NewRule, Rule } from './api.gen';
import type { ViewingEvent } from './rule-text';

export const EFFECTS = ['dim', 'scene', 'off'] as const;

export type Effect = (typeof EFFECTS)[number];

export const SECONDS = [0, 1, 3, 10] as const;

/** What the lights do at one moment while it is being chosen. */
export interface MomentDraft {
  effect: Effect;
  brightness: number;
  scene: string;
  seconds: number;
}

/** The moment a rule is set for: a room, the Hue lights it drives and the
 *  moment of a title. */
export interface Moment {
  room: string;
  group: HueGroup;
  event: ViewingEvent;
}

/** Where the choice starts: dimmed to a fifth over three seconds, with the
 *  group's first scene ready if one is picked instead. */
export function blankDraft(group: HueGroup): MomentDraft {
  return { effect: 'dim', brightness: 20, scene: group.scenes[0]?.id ?? '', seconds: 3 };
}

/** Where changing a moment starts: what `rule` already does, or the blank
 *  draft when the moment has no rule yet. */
export function draftOf(rule: Rule | undefined, group: HueGroup): MomentDraft {
  const blank = blankDraft(group);
  if (!rule) {
    return blank;
  }
  return {
    effect: effectOfRule(rule),
    brightness: brightnessIn(rule, blank.brightness),
    scene: rule.scene ?? blank.scene,
    seconds: rule.seconds,
  };
}

function brightnessIn(rule: Rule, fallback: number): number {
  const brightness = rule.brightness ?? 0;
  return brightness > 0 ? brightness : fallback;
}

function effectOfRule(rule: Rule): Effect {
  const unlit: Effect = rule.brightness === 0 ? 'off' : 'dim';
  return rule.scene ? 'scene' : unlit;
}

/** The effect a picked value names, if it names one. */
export function effectOf(value: string): Effect | undefined {
  return EFFECTS.find((effect) => effect === value);
}

/** The rule `draft` makes for `moment`. */
export function ruleOf(draft: MomentDraft, moment: Moment): NewRule {
  const scene =
    draft.effect === 'scene'
      ? moment.group.scenes.find((one) => one.id === draft.scene)
      : undefined;
  return {
    room: moment.room,
    event: moment.event,
    light: moment.group.id,
    lightName: moment.group.name,
    scene: scene?.id ?? null,
    sceneName: scene?.name ?? null,
    brightness: scene ? null : brightnessOf(draft),
    seconds: draft.seconds,
  };
}

function brightnessOf(draft: MomentDraft): number {
  return draft.effect === 'off' ? 0 : draft.brightness;
}
