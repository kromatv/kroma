import type { PlayerFilm } from './use-player-film.hook';
import type { PlayerNav } from './use-player-nav.hook';
import { usePlayerEnding } from './use-player-ending.hook';
import { useResumeNotice } from './use-resume-notice.hook';

/** What comes up over the film on its own: the resume card, the skip pill, the next
 *  episode's card and the end screen. */
export function usePlayerCards({ c, slots, close }: PlayerFilm, nav: PlayerNav) {
  const { resume, skipIntro } = slots;
  const notice = useResumeNotice({
    at: resume?.at,
    cur: c.cur,
    playing: c.playing,
    waiting: c.waiting,
  });
  // The skip pill waits: it is the same corner as the resume prompt, and the
  // remote belongs to whichever of the two is drawn.
  const intro = skipIntro && {
    active: skipIntro.active === true && !notice.shown,
    onSkip: skipIntro.onSkip,
  };
  const ending = usePlayerEnding({
    controller: c,
    slots,
    onLeave: () => close('ended'),
    onClearOverlay: nav.closeOverlay,
  });
  return { notice, intro, ending };
}
