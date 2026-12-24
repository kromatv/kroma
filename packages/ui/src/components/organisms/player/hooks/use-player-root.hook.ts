import { type RefObject, useRef, useState } from 'react';

import { usePlayerKeys } from '#ui/lib/player/use-player-keys.hook';
import { usePlayerAmbient } from '../lib/ambient-light';
import type { PanelHandle } from '../lib/nav';
import { usePanelSlide } from '../lib/panel-slide.hook';
import { chromeState } from '../player-chrome-state';
import { useChapterTrack } from './use-chapter-track.hook';
import { usePlayerCards } from './use-player-cards.hook';
import { usePlayerControls } from './use-player-controls.hook';
import { type PlayerFilm, type PlayerFilmOptions, usePlayerFilm } from './use-player-film.hook';

interface Remote {
  active?: boolean;
  film: PlayerFilm;
  controls: ReturnType<typeof usePlayerControls>;
  cards: ReturnType<typeof usePlayerCards>;
  panelRef: RefObject<PanelHandle | null>;
}

function useRemote({ active, film, controls, cards, panelRef }: Remote): void {
  const { nav, nudges, locked } = controls;
  const { notice, ending } = cards;
  usePlayerKeys({
    active,
    nav,
    controller: film.c,
    flags: film.flags,
    panelRef,
    locked,
    seekNudge: nudges.seek,
    setVolume: nudges.setVolume,
    resume: { active: notice.shown, onBack: notice.dismiss },
    credits: { active: ending.credits.show, onBack: ending.credits.cancel },
    postPlay: { active: ending.over, onBack: ending.goHome },
  });
}

/** Everything the chrome draws from, one hook per concern. */
export function usePlayerRoot({ active, ...host }: PlayerFilmOptions & { active?: boolean }) {
  const film = usePlayerFilm(host);
  const { c, flags, slots } = film;
  const controls = usePlayerControls(film);
  const { nav, layout } = controls;
  const cards = usePlayerCards(film, nav);
  const panelRef = useRef<PanelHandle>(null);
  const [statsOn, setStatsOn] = useState(false);
  useRemote({ active, film, controls, cards, panelRef });

  const { over, credits } = cards.ending;
  const upNext = slots.upNext.data;
  const chrome = chromeState({ nav, upNext, over, nextCard: credits.show, layout });
  return {
    ...film,
    ...controls,
    ...cards,
    chrome,
    panelRef,
    statsOn,
    setStatsOn,
    settings: usePanelSlide(chrome.settingsOpen),
    ambient: usePlayerAmbient(flags, c),
    chapterTrack: useChapterTrack(slots.transport.chapters, slots.credits.markers, c.dur),
  };
}

export type PlayerView = ReturnType<typeof usePlayerRoot>;
