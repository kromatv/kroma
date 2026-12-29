import type { MediaItem } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';
import { useFlag } from '@kromatv/core/react';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useEffect, useEffectEvent } from 'react';
import { openingFilter } from '#tv/features/playback/player/opening-filter';
import { usePlaybackBackend } from '#tv/features/playback/player/playback-backend';
import { openingAudioIndex } from '#tv/features/playback/player/use-audio-pick.hook';
import { useEnginePlan } from '#tv/features/playback/player/use-engine-plan.hook';
import { useClient } from '#tv/shared/navigation/router';
import { renditionFor } from '#tv/shared/playback/engine';
import { usePlaybackCapabilities } from '#tv/shared/providers/playback-capabilities';
import { useLangPrefs } from '#tv/shared/settings/lang-pref.hook';

const SETTLED_MS = 300;

function useMasterUrl(item: MediaItem): (startSec: number) => string | null {
  const client = useClient();
  const capabilities = usePlaybackCapabilities();
  const deviceStore = useDeviceStore();
  const backend = usePlaybackBackend();
  const { plan } = useEnginePlan(item);
  const { audio } = useLangPrefs();
  const hasKv1 = useFlag('kv1');
  return (startSec) =>
    backend.masterUrl({
      plan,
      capabilities,
      client,
      item,
      startSec,
      rendition: renditionFor(item, openingAudioIndex(item, audio)),
      audioFilter: openingFilter(deviceStore, { surface: plan.surface, hasKv1 }),
    });
}

/** Asks the server to get ready what the player would open for `item`, where the
 * viewer left it. Draws nothing, and asks nothing for a title played from its own
 * file. */
export function TitleAhead({ item }: Readonly<{ item: MediaItem }>): null {
  const client = useClient();
  const masterUrl = useMasterUrl(item);
  const getReady = useEffectEvent(async () => {
    const leftAt = await client.playback.itemProgress(item.id);
    const url = masterUrl(resumeSeconds(leftAt, item.durationMs));
    if (url) {
      await fetch(url, { method: 'POST' });
    }
  });
  useEffect(() => {
    const timer = setTimeout(() => void getReady().catch(() => undefined), SETTLED_MS);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
