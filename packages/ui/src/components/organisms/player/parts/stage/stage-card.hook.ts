import { useEffect, useMemo, useState } from 'react';
import { CARD_RADIUS, cardCorner, useStageZoom, zoomStyle } from '#ui/lib/player/stage-zoom';
import { useStageRatio } from '#ui/lib/player/stage-ratio.hook';
import { CARD_MS } from '../../lib/panel-slide.hook';
import { type StageCard, stageCard } from '../../lib/stage-card';
import type { SurfaceShrink } from '../../lib/surface-shrink';
import type { PlayerController } from '../../types';
import type { StageProps } from './stage.component';
import type { CardHold } from './stage-boxes';
import { STAGE_ID } from './stage-ids';

const UNMEASURED_RATIO = 16 / 9;

type ZoomedStage = Readonly<Pick<StageProps, 'stageSize' | 'settingsShrink'>>;

/** The settings card for this stage and picture. A television shell fits a
 * 1920x1080 canvas into the window it was given, so the shape is the stage's
 * own and never the window's. */
export function useStageCard(size: { width: number; height: number }, aspect?: number): StageCard {
  const { width, height } = size;
  const ratio = useStageRatio(STAGE_ID, height > 0 ? width / height : UNMEASURED_RATIO);
  return useMemo(() => stageCard(width, width / ratio, aspect), [width, ratio, aspect]);
}

/** The scale of a stage that shrinks onto the card with everything on it. None
 * for a hardware plane, which no transform reaches. */
export function useCardZoom(shrink: SurfaceShrink, card: StageCard, stage: ZoomedStage) {
  const { settingsShrink, stageSize } = stage;
  const scales = shrink === 'transform';
  const zoom = useStageZoom(settingsShrink, scales);
  return { zoom, zoomed: scales ? zoomStyle(zoom, card, stageSize.width, settingsShrink) : null };
}

/** The radius the picture's box rounds itself to. Snapped, not eased: a radius
 * is not a native-driver property. It arrives with the card and leaves once the
 * picture is back. */
export function useCardCorner(hold: CardHold): number {
  const onCard = hold !== null;
  const [rounded, setRounded] = useState(onCard);
  if (onCard && !rounded) {
    setRounded(true);
  }
  useEffect(() => {
    if (onCard) {
      return undefined;
    }
    const out = setTimeout(() => setRounded(false), CARD_MS);
    return () => clearTimeout(out);
  }, [onCard]);
  return cardCorner(rounded ? CARD_RADIUS : 0);
}

/** Sends a hardware plane behind the page to the card and back. It snaps:
 * animating the display rect reconfigures the hardware scaler on every call and
 * lags badly on real TVs. */
export function usePlaneOnCard(
  hold: CardHold,
  { rect }: StageCard,
  setPlaneRect: PlayerController['setPlaneRect'],
): void {
  const active = hold === 'plane';
  useEffect(() => {
    setPlaneRect?.(active ? rect : null);
  }, [active, rect, setPlaneRect]);
  // Restore fullscreen on teardown, or leaving with settings open strands the
  // plane at card size behind the next screen.
  useEffect(() => () => setPlaneRect?.(null), [setPlaneRect]);
}
