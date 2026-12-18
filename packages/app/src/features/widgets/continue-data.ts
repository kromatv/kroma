import type { KromaClient } from '@kromatv/client';
import type { ContinueItem, MediaItem } from '@kromatv/client/media';
import {
  continueLabel,
  formatRuntime,
  hashString,
  watchedFraction,
  watchNextEntries,
} from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { WidgetImage } from '@kromatv/widgets';

const ENTRIES = 4;
const ART_WIDTH = 364;
const SEPARATOR = ' · ';

/** One title to resume, every text already in the reader's language. */
export type ContinueEntry = {
  title: string;
  episode: string;
  left: string;
  meta: string;
  progress: number;
  href: string;
  backdrop: string;
};

/** What the continue widget is filled with. `first` and `rest` split `items`,
 * since a template cannot skip into a list. */
export type ContinueData = {
  heading: string;
  emptyTitle: string;
  emptyHint: string;
  first: ContinueEntry | null;
  rest: ContinueEntry[];
  items: ContinueEntry[];
  inline: string;
};

export type ContinuePublish = { data: ContinueData; images: WidgetImage[] };

type Sources = { client: KromaClient; t: Translate };

function artOf(item: MediaItem, client: KromaClient): string | null {
  const { artwork } = client.media;
  const poster = item.metadata?.posterUrl ? artwork.posterFor(item, ART_WIDTH) : null;
  return artwork.backdropFor(item, ART_WIDTH) ?? poster;
}

function imageFor(item: MediaItem, client: KromaClient): WidgetImage | null {
  const url = artOf(item, client);
  if (!url) {
    return null;
  }
  const extension = /\.([a-z\d]+)$/i.exec(new URL(url).pathname)?.[1] ?? 'jpg';
  const name = hashString(`${url}@${ART_WIDTH}`).toString(36);
  return { url, file: `${name}.${extension.toLowerCase()}` };
}

function episodeLine({ season, episode }: MediaItem, t: Translate): string {
  return season == null || episode == null ? '' : t('content.noteEpisode', { season, episode });
}

function timeLeft(entry: ContinueItem, t: Translate): string {
  if (entry.positionMs <= 0) {
    return t('content.upNext');
  }
  const total = entry.durationMs ?? entry.item.durationMs ?? 0;
  const time = formatRuntime(t, total - entry.positionMs);
  return time ? t('widgets.timeLeft', { time }) : '';
}

function toEntry(entry: ContinueItem, image: WidgetImage | null, t: Translate): ContinueEntry {
  const episode = episodeLine(entry.item, t);
  const left = timeLeft(entry, t);
  return {
    title: continueLabel(entry.item).title,
    episode,
    left,
    meta: [episode, left].filter(Boolean).join(SEPARATOR),
    progress: watchedFraction(entry),
    href: `kroma://player/${encodeURIComponent(entry.item.id)}`,
    backdrop: image?.file ?? '',
  };
}

/** The continue widget's data and the images it names, from the server's
 * resume list: the entries a launcher row may carry, newest first. */
export function continueData(
  items: readonly ContinueItem[],
  { client, t }: Sources,
): ContinuePublish {
  const kept = watchNextEntries(items).slice(0, ENTRIES);
  const images = kept.map((entry) => imageFor(entry.item, client));
  const entries = kept.map((entry, at) => toEntry(entry, images[at] ?? null, t));
  const [first = null, ...rest] = entries;
  const emptyTitle = t('widgets.continueEmpty');
  return {
    data: {
      heading: t('content.continueWatching'),
      emptyTitle,
      emptyHint: t('widgets.continueEmptyHint'),
      first,
      rest,
      items: entries,
      inline: first ? [first.title, first.left].filter(Boolean).join(SEPARATOR) : emptyTitle,
    },
    images: [...new Map(images.flatMap((image) => (image ? [[image.file, image]] : []))).values()],
  };
}
