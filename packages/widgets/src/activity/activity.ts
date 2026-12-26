import type { WidgetImage } from '../publish/widget-store';

/** What a Live Activity can follow. One of each is on screen at a time. */
export type ActivityKind = 'downloads';

/** The texts its views need besides the ones of the moment, in the reader's
 * language: its buttons, the time left around `{time}`, and what stands there once
 * that time is over and nothing newer was said. */
export type ActivityLabels = { pause: string; resume: string; timeLeft: string; late: string };

/** A Live Activity at one moment. `elapsed` of `total` seconds are behind it, and
 * while it `runs` iOS moves the bar and counts the time left by itself, with the
 * app asleep. `resting` is a pause the person asked for. */
export type LiveActivity = {
  kind: ActivityKind;
  /** Where a press on it goes. */
  href: string;
  labels: ActivityLabels;
  title: string;
  detail: string;
  elapsed: number;
  total: number;
  runs: boolean;
  resting: boolean;
};

/** A button of a Live Activity, as iOS reports its press. */
export type ActivityPress = { id: string; kind: ActivityKind; action: string };

/** An activity with the picture beside it. */
export type PicturedActivity = { activity: LiveActivity; picture: WidgetImage | null };
