import type { WidgetImage } from '../publish/widget-store';

/** What a Live Activity can follow. One of each is on screen at a time. */
export type ActivityKind = LiveActivity['kind'];

/** The texts the views of the downloads need besides the ones of the moment, in the
 * reader's language: their buttons, the time left around `{time}`, and what stands
 * there once that time is over and nothing newer was said. */
export type DownloadsLabels = { pause: string; resume: string; timeLeft: string; late: string };

/** The buttons of the remote of a TV, in the reader's language. */
export type RemoteLabels = Record<'pause' | 'resume' | 'back' | 'forward' | 'stop', string>;

type Told =
  | {
      kind: 'downloads';
      labels: DownloadsLabels;
      /** What comes in a second, in words, beside the time left. */
      pace: string | null;
      /** The language iOS writes a time left of an hour or more in. */
      language: string;
    }
  | { kind: 'remote'; labels: RemoteLabels };

/** A Live Activity at one moment. `elapsed` of `total` seconds are behind it, and
 * while it `runs` iOS moves the bar and counts the time left by itself, with the
 * app asleep. `resting` is a pause the person asked for. */
export type LiveActivity = Told & {
  /** Where a press on it goes. */
  href: string;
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
