import type { EngineListeners } from '#tv/shared/playback/engine';

export interface ClipState {
  cur: number;
  dur: number;
  bufEnd: number;
  playing: boolean;
  waiting: boolean;
  ready: boolean;
  failed: boolean;
  aspect: number | undefined;
  endedNonce: number;
}

export const CLIP_START: ClipState = {
  cur: 0,
  dur: 0,
  bufEnd: 0,
  playing: false,
  waiting: true,
  ready: false,
  failed: false,
  aspect: undefined,
  endedNonce: 0,
};

const drawnAspect = (aspect: number) =>
  aspect > 0 && Number.isFinite(aspect) ? aspect : undefined;

/** What an engine says of a clip, written into its state. `start` runs the first
 * time the clip is ready, and never again: the viewer may have paused it since. */
export function clipListeners(
  change: (next: (state: ClipState) => ClipState) => void,
  start: () => void,
): EngineListeners {
  let started = false;
  const patch = (next: Partial<ClipState>) => change((state) => ({ ...state, ...next }));
  return {
    onTime: (cur) => patch({ cur }),
    onDuration: (dur) => {
      if (dur > 0) {
        patch({ dur });
      }
    },
    onBuffered: (end) => patch({ bufEnd: end ?? 0 }),
    onPlay: () => patch({ playing: true, waiting: false }),
    onPause: () => patch({ playing: false }),
    onWaiting: () => patch({ waiting: true }),
    onPlaying: () => patch({ waiting: false }),
    onEnded: () => change((state) => ({ ...state, endedNonce: state.endedNonce + 1 })),
    onError: () => patch({ failed: true, waiting: false }),
    onAspect: (aspect) => patch({ aspect: drawnAspect(aspect) }),
    onReady: () => {
      patch({ ready: true, waiting: false });
      if (!started) {
        started = true;
        start();
      }
    },
  };
}
