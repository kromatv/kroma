import type { MessageKey } from '@kromatv/i18n';
import type { UpNextItem } from '#ui/components/organisms/player/parts/up-next-card';

export interface UpNextData {
  nextEpisodes: UpNextItem[];
  recommendations: UpNextItem[];
}

export interface UpNextSection {
  title: MessageKey;
  /** The items cut into the lines the eye sees, which the focus grid walks. */
  rows: UpNextItem[][];
}

const rowsOf = (items: readonly UpNextItem[], columns: number): UpNextItem[][] =>
  items.flatMap((_, at) => (at % columns === 0 ? [items.slice(at, at + columns)] : []));

/** The groups an open sheet lists, `columns` to a line, the next episodes first and
 *  empty ones left out. */
export function upNextSections(data: UpNextData, columns: number): UpNextSection[] {
  const sections: UpNextSection[] = [
    { title: 'player.nextEpisodes', rows: rowsOf(data.nextEpisodes, columns) },
    { title: 'player.recommendations', rows: rowsOf(data.recommendations, columns) },
  ];
  return sections.filter(({ rows }) => rows.length > 0);
}

/** What a parked sheet shows of them: the first line of the first group. */
export function peekOf(sections: readonly UpNextSection[]): UpNextSection[] {
  return sections.slice(0, 1).map(({ title, rows }) => ({ title, rows: rows.slice(0, 1) }));
}
