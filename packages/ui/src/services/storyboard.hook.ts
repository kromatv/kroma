import type { KromaClient } from '@kromatv/client';
import type { ItemId, StoryboardManifest } from '@kromatv/client/media';
import { useCallback, useEffect, useState } from 'react';
import { Image } from 'react-native';
import { webDocument } from '#ui/lib/dom/dom';
import { lazySheetWait, StoryboardPoll } from './storyboard-poll';
import { type StoryboardSheet, type StoryboardTile, storyboardTile } from './storyboard-tile';

export interface Storyboard {
  ready: boolean;
  tile: (sec: number, displayW: number) => StoryboardTile | null;
}

interface SheetRequest {
  client: KromaClient;
  itemId: ItemId;
  generate: boolean;
  asks: boolean;
}

interface StoryboardOptions {
  /** `false` asks once, and never has the server build the sheet. */
  generate?: boolean;
  /** The sheet already on this device, or null for a title that has none there.
   *  Nothing is asked of the server then. */
  kept?: StoryboardSheet | null;
}

const askOnce = () => null;

function onPageShown(run: () => void): () => void {
  const page = webDocument();
  const shown = () => {
    if (page?.visibilityState === 'visible') {
      run();
    }
  };
  page?.addEventListener('visibilitychange', shown);
  return () => page?.removeEventListener('visibilitychange', shown);
}

function watchSheet(
  { client, itemId, generate }: Omit<SheetRequest, 'asks'>,
  onReady: (sheet: StoryboardSheet) => void,
): () => void {
  let left = false;
  const preload = (manifest: StoryboardManifest) => {
    const url = client.media.artwork.resolve(manifest.url) ?? manifest.url;
    Image.prefetch(url)
      .then(() => {
        if (!left) {
          onReady({ manifest, url });
        }
      })
      .catch(() => undefined);
  };
  const poll = new StoryboardPoll({
    load: () => client.media.storyboard(itemId),
    onSheet: preload,
    waitAfter: generate ? lazySheetWait : askOnce,
  });
  poll.start();
  const unwatch = generate ? onPageShown(poll.start) : undefined;
  return () => {
    left = true;
    poll.stop();
    unwatch?.();
  };
}

function useSheet({ client, itemId, generate, asks }: SheetRequest): StoryboardSheet | null {
  const [sheet, setSheet] = useState<StoryboardSheet | null>(null);
  const [seen, setSeen] = useState({ client, itemId, generate });
  if (seen.client !== client || seen.itemId !== itemId || seen.generate !== generate) {
    setSeen({ client, itemId, generate });
    setSheet(null);
  }
  useEffect(
    () => (asks ? watchSheet({ client, itemId, generate }, setSheet) : undefined),
    [client, itemId, generate, asks],
  );
  return sheet;
}

/**
 * Loads an item's scrub-bar storyboard for the seek preview, its picture
 * included. The server builds the sheet the first time it is asked for, so this
 * asks again until it is there.
 */
export function useStoryboard(
  client: KromaClient,
  itemId: ItemId,
  { generate = true, kept }: StoryboardOptions = {},
): Storyboard {
  const asks = kept === undefined;
  const served = useSheet({ client, itemId, generate, asks });
  const sheet = asks ? served : kept;
  const tile = useCallback(
    (sec: number, displayW: number) => (sheet ? storyboardTile(sheet, sec, displayW) : null),
    [sheet],
  );
  return { ready: sheet !== null, tile };
}

export type { StoryboardTile };
