import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import type { GoogleCastLoad } from './bridge';
import { type GoogleCastChoice, planStream } from './plan';
import type { GoogleCastRung } from './rungs';

/** What building a LOAD needs from the platform. `absolute` resolves a URL
 *  the client built against what the TV can fetch; `masterStart` answers where
 *  an anchored remux really starts, in seconds of the title. */
export interface GoogleCastLoadDeps {
  client: KromaClient;
  t: Translate;
  absolute: (url: string) => string;
  masterStart: (url: string, requestedSec: number) => Promise<number>;
}

/** A title to load, where and how. `atSec` is seconds into the title. */
export interface GoogleCastAsk {
  item: MediaItem;
  choice: GoogleCastChoice;
  atSec: number;
  rung: GoogleCastRung;
}

/** A LOAD without the note it leaves on the TV, and the second of the title the TV's own clock counts
 *  from. */
export interface PlannedLoad {
  load: Omit<GoogleCastLoad, 'note'>;
  originSec: number;
}

const HLS_TYPE = 'application/x-mpegURL';

function episodeHeadline(item: MediaItem): { title: string; subtitle: string | null } {
  const number = item.season && item.episode ? ` · S${item.season}E${item.episode}` : '';
  return {
    title: item.episodeTitle ?? item.title,
    subtitle: item.showTitle ? `${item.showTitle}${number}` : null,
  };
}

function headline(item: MediaItem): { title: string; subtitle: string | null } {
  if (item.kind === 'episode') {
    return episodeHeadline(item);
  }
  return { title: item.metadata?.title ?? item.title, subtitle: item.year ? `${item.year}` : null };
}

function artwork(deps: GoogleCastLoadDeps, item: MediaItem): string | null {
  const { artwork: art } = deps.client.media;
  const image = art.backdropFor(item, 1280) ?? art.resolve(item.metadata?.posterUrl, 720);
  return image ? deps.absolute(image) : null;
}

/** The LOAD for `ask`: an anchored remux of the title, with the chosen audio
 *  track and subtitle, starting at `atSec`. Every URL carries the account's
 *  media ticket as it is now, so refresh the session first. */
export async function planLoad(deps: GoogleCastLoadDeps, ask: GoogleCastAsk): Promise<PlannedLoad> {
  const { item, choice, atSec } = ask;
  const { aac, declaration } = planStream(item, ask.rung, choice);
  const { media } = deps.client;
  const url = deps.absolute(
    media.hlsMasterUrl(item.id, aac, atSec, choice.audioIndex, declaration),
  );
  const originSec = await deps.masterStart(url, atSec);
  const durationMs = item.durationMs ?? null;
  const load: PlannedLoad['load'] = {
    itemId: item.id,
    url,
    contentType: HLS_TYPE,
    startSec: Math.max(0, atSec - originSec),
    durationSec: durationMs === null ? null : Math.max(0, durationMs / 1000 - originSec),
    ...headline(item),
    image: artwork(deps, item),
  };
  return { load, originSec };
}
