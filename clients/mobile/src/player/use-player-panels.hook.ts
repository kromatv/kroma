import { useState } from 'react';
import type { SheetView } from './sheet-menu.component';
import { useSubAppearance } from './use-sub-appearance.hook';

/** What the viewer opened or set over the video: the settings sheet, on the
 * view it was asked for (null: closed), the televisions, who is on screen, the
 * statistics, a picture that fills the screen, and how subtitles look. */
export function usePlayerPanels() {
  const [sheet, setSheet] = useState<SheetView | null>(null);
  const [castOpen, setCastOpen] = useState(false);
  const [sceneOpen, setSceneOpen] = useState(false);
  const [statsOn, setStatsOn] = useState(false);
  const [fill, setFill] = useState(false);
  const [appearance, setAppearance] = useSubAppearance();
  return {
    sheet,
    openSheet: (view: SheetView = 'menu') => setSheet(view),
    closeSheet: () => setSheet(null),
    castOpen,
    openCast: () => setCastOpen(true),
    closeCast: () => setCastOpen(false),
    sceneOpen,
    openScene: () => setSceneOpen(true),
    closeScene: () => setSceneOpen(false),
    statsOn,
    toggleStats: () => setStatsOn((shown) => !shown),
    fill,
    setFill,
    appearance,
    setAppearance,
  };
}

export type PlayerPanels = ReturnType<typeof usePlayerPanels>;
