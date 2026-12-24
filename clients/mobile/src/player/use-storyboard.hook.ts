import type { KromaClient } from '@kromatv/client';
import type { MediaItem, StoryboardManifest } from '@kromatv/client/media';
import { useEffect, useState } from 'react';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { type StoryboardTile, storyboardTile } from './storyboard-tile';

const POLL_MS = 5000;

type Ask = () => ReturnType<KromaClient['media']['storyboard']>;

function awaitStoryboard(ask: Ask, onReady: (manifest: StoryboardManifest) => void): () => void {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const poll = () => {
    ask()
      .then((answer) => {
        if (cancelled || !answer) {
          return;
        }
        if (answer === 'pending') {
          timer = setTimeout(poll, POLL_MS);
        } else {
          onReady(answer);
        }
      })
      .catch(() => undefined);
  };
  poll();
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}

interface StoryboardRequest {
  client: KromaClient;
  item: MediaItem;
  enabled: boolean;
  offline?: DownloadEntry;
}

function useManifest({ client, item, enabled, offline }: StoryboardRequest) {
  const kept = offline?.storyboard;
  const [manifest, setManifest] = useState(kept?.manifest ?? null);
  const asked = enabled && !kept;
  useEffect(
    () =>
      asked ? awaitStoryboard(() => client.media.storyboard(item.id), setManifest) : undefined,
    [client, item.id, asked],
  );
  return manifest;
}

/** The previews of a title for its scrub bar, from its download when it has
 * one. The server draws a storyboard when first asked for it, so this asks
 * again until it is there. */
export function useStoryboard(
  request: StoryboardRequest,
): (absSec: number) => StoryboardTile | null {
  const { client, offline } = request;
  const manifest = useManifest(request);
  return (absSec) => {
    if (!manifest) {
      return null;
    }
    const kept = offline?.storyboard?.spritePath;
    const sheet = kept ?? client.media.artwork.resolve(manifest.url) ?? manifest.url;
    return storyboardTile(manifest, sheet, absSec);
  };
}
