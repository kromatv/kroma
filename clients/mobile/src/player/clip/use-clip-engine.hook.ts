import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Transport } from '#mobile/player/engine';
import { togglePlay } from '#mobile/player/engine/native-clock';
import { useNativePlayer } from '#mobile/player/engine/native-player.hook';
import { useView } from '#mobile/player/engine/view.hook';
import { usePlaybackOwner } from '#mobile/player/playback-owner';
import { openClip, seekClip } from './clip-controls';
import { listenToClip } from './clip-events';
import { openingClip, openingClipView, shutdownClip } from './clip-rig';

interface ClipEngine extends Transport {
  failed: boolean;
  endedNonce: number;
  shutdown(): void;
}

/** The phone player over one plain progressive file, such as a trailer: no
 * remux, no track to switch and nothing to resume or report. `uri` null holds it
 * waiting; the first one opens and plays. It takes the app's single playback
 * lease, so whatever else was playing stops. */
export function useClipEngine(uri: string | null, title: string): ClipEngine {
  const [core] = useState(openingClip);
  const [view, show] = useView(openingClipView);
  const player = useNativePlayer();
  const rig = useMemo(() => ({ player, core, show }), [player, core, show]);

  const shutdown = useCallback(() => shutdownClip(rig), [rig]);
  usePlaybackOwner(shutdown);

  useEffect(() => {
    if (uri && core.active) {
      openClip(rig, uri, title);
    }
  }, [uri, title, rig, core]);
  useEffect(() => listenToClip(rig), [rig]);

  const seekTo = useCallback((sec: number) => seekClip(rig, sec), [rig]);
  const skip = useCallback((delta: number) => seekClip(rig, core.at + delta), [rig, core]);
  const toggle = useCallback(() => {
    if (core.active) {
      togglePlay(player);
    }
  }, [player, core]);

  return { player, ...view, togglePlay: toggle, seekTo, skip, shutdown };
}
