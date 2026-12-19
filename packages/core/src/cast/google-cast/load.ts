import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import type { GoogleCastLoad, GoogleCastTextTrack } from './bridge';
import { type GoogleCastChoice, type GoogleCastStream, planStream } from './plan';
import type { GoogleCastRung } from './rungs';
import { castableSubtitles, subtitleLabel, textTrackId } from './tracks';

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

/** A LOAD ready to send, the stream it carries, and the second of the title
 *  the TV's own clock counts from. */
export interface PlannedLoad {
  load: GoogleCastLoad;
  stream: GoogleCastStream;
  originSec: number;
}

const HLS_TYPE = 'application/x-mpegURL';

interface Placed {
  url: string;
  contentType: string;
  hls: boolean;
  originSec: number;
  textTracks: GoogleCastTextTrack[];
}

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

function sideLoaded(deps: GoogleCastLoadDeps, item: MediaItem): GoogleCastTextTrack[] {
  return castableSubtitles(item).map(({ index, track }) => ({
    id: textTrackId(index),
    url: deps.absolute(deps.client.media.subtitleUrl(item.id, index)),
    name: subtitleLabel(deps.t, track),
    language: track.language,
  }));
}

async function place(
  deps: GoogleCastLoadDeps,
  ask: GoogleCastAsk,
  stream: GoogleCastStream,
): Promise<Placed> {
  const { item, choice, atSec } = ask;
  if (stream.kind === 'direct') {
    const url = deps.absolute(deps.client.media.streamUrl(item.id));
    const textTracks = sideLoaded(deps, item);
    return { url, contentType: stream.contentType, hls: false, originSec: 0, textTracks };
  }
  const { aac, declaration } = stream;
  const master = deps.client.media.hlsMasterUrl(
    item.id,
    aac,
    atSec,
    choice.audioIndex,
    declaration,
  );
  const url = deps.absolute(master);
  const originSec = await deps.masterStart(url, atSec);
  return { url, contentType: HLS_TYPE, hls: true, originSec, textTracks: [] };
}

function activeTracks(stream: GoogleCastStream, choice: GoogleCastChoice): number[] {
  if (stream.kind === 'remux' || choice.subtitleIndex === null) {
    return [];
  }
  return [textTrackId(choice.subtitleIndex)];
}

/** The LOAD for `ask`: the file or an anchored remux of it, with the chosen
 *  audio track and subtitle, starting at `atSec`. Every URL carries the
 *  account's media ticket as it is now, so refresh the session first. */
export async function planLoad(deps: GoogleCastLoadDeps, ask: GoogleCastAsk): Promise<PlannedLoad> {
  const { item, choice, atSec } = ask;
  const stream = planStream(item, ask.rung, choice);
  const placed = await place(deps, ask, stream);
  const durationMs = item.durationMs ?? null;
  const load: GoogleCastLoad = {
    itemId: item.id,
    url: placed.url,
    contentType: placed.contentType,
    hls: placed.hls,
    startSec: Math.max(0, atSec - placed.originSec),
    durationSec: durationMs === null ? null : Math.max(0, durationMs / 1000 - placed.originSec),
    ...headline(item),
    image: artwork(deps, item),
    textTracks: placed.textTracks,
    activeTrackIds: activeTracks(stream, choice),
  };
  return { load, stream, originSec: placed.originSec };
}
