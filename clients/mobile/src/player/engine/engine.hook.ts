import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { reopenOnLostRoute } from '@kromatv/core';
import { useEffect, useMemo, useState } from 'react';
import { decideSource } from '#mobile/player/caps';
import { usePlaybackOwner } from '#mobile/player/playback-owner';
import { setSubtitle } from './controls';
import { useEngineControls } from './controls.hook';
import { listen } from './events';
import { load, reload } from './load';
import { useNativePlayer } from './native-player.hook';
import { openingCore, openingView } from './opening';
import type { Engine, EngineRig } from './types';
import { useView } from './view.hook';

export type { AudioFilterMode, Engine, EngineState, Transport } from './types';

/** What to play: `localUri` is a download, played instead of the server, and
 * `audioIndex` the track the title opens on. */
export interface EngineRequest {
  client: KromaClient;
  item: MediaItem;
  startSec: number;
  localUri?: string;
  audioIndex?: number;
  subtitle?: string | null;
}

function useLostRoute(rig: EngineRig): void {
  useEffect(
    () =>
      reopenOnLostRoute(rig.client.route, {
        follows: () => rig.localUri !== undefined,
        reopen: () => reload(rig),
      }),
    [rig],
  );
}

/** expo-video over one absolute clock: a file uses its own timeline, and a
 * master, which starts at 0, adds the second it is anchored at. */
export function useKromaEngine(request: EngineRequest): Engine {
  const { client, item, startSec, localUri, audioIndex = 0, subtitle = null } = request;
  const decision = useMemo(() => decideSource(item), [item]);
  const [core] = useState(() =>
    openingCore({ decision, startSec, localUri, audioIndex, subtitle }),
  );
  const [view, show] = useView(() => openingView(core, startSec, (item.durationMs ?? 0) / 1000));
  const player = useNativePlayer();
  const rig = useMemo<EngineRig>(
    () => ({ client, item, localUri, player, core, show }),
    [client, item, localUri, player, core, show],
  );

  useEffect(() => listen(rig), [rig]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- open once per item; startSec and the rig must not reload it mid-playback
  useEffect(() => {
    void load(rig, startSec);
  }, [item.id]);

  useEffect(() => setSubtitle(rig, subtitle), [rig, subtitle]);
  useLostRoute(rig);

  const controls = useEngineControls(rig, { durSec: view.dur, directPlayable: decision.direct });
  usePlaybackOwner(controls.shutdown);

  return { player, offline: Boolean(localUri), ...view, ...controls };
}
