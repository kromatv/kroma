import type { CheckId } from '../list';
import type { Viewer } from '../viewers/viewer';

/** How one line of the list is tried. */
export interface Check {
  readonly id: CheckId;
  /** Nothing after it can be tried when it fails. */
  readonly needed?: boolean;
  /** A second try would hide what the first one found. */
  readonly once?: boolean;
  /** How long it may take, when that is more than four minutes. */
  readonly longestMs?: number;
  /** Whether the line means something on this app. Always, when absent. */
  readonly suits?: (viewer: Viewer) => boolean;
  /** Throws when the line is not true. May answer with a detail worth keeping, such as how long
   * it took. */
  readonly run: (viewer: Viewer) => Promise<string | undefined>;
}

/** How one check went on one app. */
export interface Outcome {
  readonly id: CheckId;
  readonly passed: boolean;
  readonly seconds: number;
  /** 2 when it passed or failed on a second try, 0 when it was not tried. */
  readonly tries: number;
  readonly note?: string;
  readonly picture?: string;
}
