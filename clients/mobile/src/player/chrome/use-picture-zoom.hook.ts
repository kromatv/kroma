import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { fillAsked } from './picture-touch';

const NOTE_MS = 1100;

interface PictureZoom {
  fill: boolean;
  onZoom: (fill: boolean) => void;
}

/** Switches a picture between whole and filling the screen on a pinch. `note`
 * says which for a moment. */
export function usePictureZoom({ fill, onZoom }: PictureZoom) {
  const t = useT();
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) {
      return undefined;
    }
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  const pinch = (scale: number) => {
    const asked = fillAsked(scale);
    if (asked === null || asked === fill) {
      return;
    }
    onZoom(asked);
    setNote(asked ? t('player.zoomFill') : t('player.zoomFit'));
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  return { note, pinch };
}
