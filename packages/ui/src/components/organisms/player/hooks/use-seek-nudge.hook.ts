import { useRef, useState } from 'react';
import type { PlayerController } from '#ui/components/organisms/player/types';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { type Burst, nextBurst } from '../lib/seek-burst';
import { useOneTimer } from './use-one-timer.hook';

// Longer than the gap between two repeats of a held key, so a run of taps is one seek: each seek
// re-anchors the HLS master.
const COMMIT_MS = 500;

/** The seek in progress, for the stage to show: how far the presses so far have
 *  moved the cursor from where the film was, signed against it. */
export interface SeekBurst {
  dir: -1 | 1;
  deltaSec: number;
  /** How many times the hold's starting pace it is moving at now: 1 for taps,
   *  climbing for as long as the key is held. */
  rate: number;
}

/**
 * `tap` is exactly one step whatever came before it. `hold` is a press from
 * something that auto-repeats, so a run of them close together becomes a scrub.
 */
export type SeekPress = 'tap' | 'hold';

export interface SeekNudge {
  /** The `seekNudge(dir, press)` the nav machine calls for ◀ / ▶ on the progress
   *  bar, the rewind / forward transport buttons and the keyboard's arrows. */
  nudge: (dir: -1 | 1, press: SeekPress) => void;
  /** Live from the first press until the coalesced seek fires, null after. */
  burst: SeekBurst | null;
}

/** What a nudge reads and drives: the playhead, the runtime, and the preview
 *  a scrub moves before one seek commits it. A remote for another screen
 *  provides these as the player's own controller does. */
export type SeekTarget = Pick<PlayerController, 'cur' | 'dur' | 'scrubPreview' | 'scrubCommit'>;

/**
 * A directional seek that ramps while a key is held: a tap moves exactly 10 s,
 * a run of taps adds up, and one real seek fires once the presses stop.
 */
export function useSeekNudge(controller: SeekTarget): SeekNudge {
  const run = useRef<Burst | null>(null);
  const sent = useRef<Burst | null>(null);
  const [drawn, setDrawn] = useState<Burst | null>(null);
  const [burst, setBurst] = useState<SeekBurst | null>(null);
  const { start } = useOneTimer();

  const commit = useStableCallback(() => {
    sent.current = run.current;
    run.current = null;
    setDrawn(sent.current);
    setBurst(null);
    controller.scrubCommit();
  });

  const nudge = useStableCallback((dir: -1 | 1, press: SeekPress) => {
    const { dur } = controller;
    const undrawn = sent.current === drawn ? null : sent.current;
    const cur = undrawn?.target ?? controller.cur;
    const next = nextBurst(run.current, { dir, press, now: Date.now(), cur, dur });
    run.current = next;
    controller.scrubPreview(next.target);
    setBurst({ dir, deltaSec: next.target - next.origin, rate: next.rate });
    start(commit, COMMIT_MS);
  });

  return { nudge, burst };
}
