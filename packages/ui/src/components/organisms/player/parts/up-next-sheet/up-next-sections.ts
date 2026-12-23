import type { MessageKey } from '@kromatv/i18n';
import {
  UP_NEXT_COLUMNS,
  type UpNextItem,
} from '#ui/components/organisms/player/parts/up-next-card';

export interface UpNextData {
  nextEpisodes: UpNextItem[];
  recommendations: UpNextItem[];
}

export interface UpNextSection {
  title: MessageKey;
  /** The items cut into the lines the eye sees, which the focus grid walks. */
  rows: UpNextItem[][];
}

const rowsOf = (items: readonly UpNextItem[]): UpNextItem[][] =>
  items.flatMap((_, at) =>
    at % UP_NEXT_COLUMNS === 0 ? [items.slice(at, at + UP_NEXT_COLUMNS)] : [],
  );

/** The groups an open sheet lists, the next episodes first, empty ones left out. */
export function upNextSections(data: UpNextData): UpNextSection[] {
  const sections: UpNextSection[] = [
    { title: 'player.nextEpisodes', rows: rowsOf(data.nextEpisodes) },
    { title: 'player.recommendations', rows: rowsOf(data.recommendations) },
  ];
  return sections.filter(({ rows }) => rows.length > 0);
}

/** What a parked sheet shows of them: the first line of the first group. */
export function peekOf(sections: readonly UpNextSection[]): UpNextSection[] {
  return sections.slice(0, 1).map(({ title, rows }) => ({ title, rows: rows.slice(0, 1) }));
}
