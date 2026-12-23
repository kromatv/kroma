import { useState } from 'react';
import type { PlayerController } from '#ui/components/organisms/player/types';
import type { PlayerSlots } from '../player-slots';
import { type CreditsState, usePlayerCredits } from './use-player-credits.hook';
import { usePlayerOutro } from './use-player-outro.hook';

const END_WINDOW_S = 2;

type Playhead = Pick<PlayerController, 'cur' | 'dur' | 'playing' | 'endedNonce' | 'seekPreview'>;

export interface PlayerEnding {
  credits: CreditsState;
  /** Whether the end screen has the stage, which it only ever takes with a film
   *  to offer on it. */
  over: boolean;
  playOffer: () => void;
  goHome: () => void;
}

interface EndingOptions {
  controller: Playhead;
  slots: Pick<PlayerSlots, 'credits' | 'postPlay' | 'upNext'>;
  /** Leave the player: the post-play's fallback home, and where an end with
   *  nothing to offer goes. */
  onLeave: () => void;
  /** Called before the end screen rises, so it never covers an open panel. */
  onClearOverlay: () => void;
}

function useNextEpisode(c: Playhead, credits: PlayerSlots['credits']): CreditsState {
  return usePlayerCredits({
    markers: credits.markers,
    dur: c.dur,
    cur: c.cur,
    seeking: c.seekPreview != null,
    endedNonce: c.endedNonce,
    hasNext: Boolean(credits.onPlay),
    onAdvance: () => credits.onPlay?.(),
    onCancel: credits.onCancel,
    cancelOn: credits.cancelOn,
  });
}

/**
 * Everything the player does as a film runs out (§10, §11), which is two
 * mutually exclusive things: with an episode queued the credits card counts
 * down to it, and with none the end raises the post-play screen or leaves.
 * Both hang off the same `endedNonce`, which is why they are one hook.
 */
export function usePlayerEnding(opts: EndingOptions): PlayerEnding {
  const { controller: c, slots, onLeave, onClearOverlay } = opts;
  const offer = slots.postPlay.item;
  const credits = useNextEpisode(c, slots.credits);

  const [over, setOver] = useState(false);
  // A film playing again from before its end is not over: a remote restarted
  // it, or something seeked back into it. The end screen falls, or it would
  // cover the picture.
  if (over && c.playing && c.cur < c.dur - END_WINDOW_S) {
    setOver(false);
  }

  usePlayerOutro({
    endedNonce: c.endedNonce,
    hasNext: Boolean(slots.credits.onPlay),
    canOffer: offer != null,
    onOffer: () => {
      onClearOverlay();
      setOver(true);
    },
    onLeave,
  });

  return {
    credits,
    over: over && offer != null,
    playOffer: () => {
      if (offer) {
        slots.upNext.onPlay?.({ id: offer.id, title: offer.title });
      }
    },
    goHome: slots.postPlay.onHome ?? onLeave,
  };
}
