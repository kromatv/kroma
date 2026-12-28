import { z } from 'zod';
import type { Drawing } from '../design/icon-design';
import { element } from '../design/markup';

const Named = z.record(z.string(), z.string());

/** Every Tabler icon: the lines of each outline and each filled shape, as path
 *  data or, where a part is painted on its own, as markup, and the words each is
 *  found by. */
export const TablerIcons = z.object({ outline: Named, filled: Named, words: Named });
export type TablerIcons = z.infer<typeof TablerIcons>;

const FILLED = '-filled';
const PREFIX = 'tabler:';
const LINES =
  'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"';

const drawn = (paint: string, d: string) =>
  d.startsWith('<') ? `<g ${paint}>${d}</g>` : `<path ${paint} d="${d}"/>`;

function bodyOf(icons: TablerIcons, icon: string): string | null {
  const outline = icons.outline[icon];
  if (outline) {
    return drawn(LINES, outline);
  }
  const filled = icon.endsWith(FILLED) ? icons.filled[icon.slice(0, -FILLED.length)] : undefined;
  return filled ? drawn('fill="currentColor"', filled) : null;
}

/** The drawing called `tabler:bell`, `tabler:bell-filled` or plain `bell`. */
export function tablerDrawing(icons: TablerIcons, name: string): Drawing | null {
  const icon = name.replace(PREFIX, '');
  const body = bodyOf(icons, icon);
  return body ? { kind: 'drawing', name: PREFIX + icon, body, box: [0, 0, 24, 24] } : null;
}

/** The same icon as a picture of its own, in `ink`. */
export function tablerPicture(icons: TablerIcons, name: string, ink: string): string | null {
  const body = isTabler(name) ? bodyOf(icons, name.replace(PREFIX, '')) : null;
  const square = { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 24 24', color: ink };
  return body ? element('svg', square, body) : null;
}

export const isTabler = (name: string): boolean => name.startsWith(PREFIX) || !name.includes(':');

function rank(name: string, words: string, query: string): number {
  if (name === query) {
    return 0;
  }
  if (name.startsWith(query)) {
    return 1;
  }
  if (name.includes(query)) {
    return 2;
  }
  return words.includes(query) ? 3 : 4;
}

const FOUND = 3;

/** The names of the icons `query` finds, the closest first, and every one for an
 *  empty query. */
export function searchTabler(icons: TablerIcons, query: string): string[] {
  const wanted = query.trim().toLowerCase().replaceAll(/\s+/g, '-');
  const outlines = Object.keys(icons.outline);
  const filled = Object.keys(icons.filled).map((icon) => icon + FILLED);
  const names = wanted === '' ? outlines : [...outlines, ...filled];
  return names
    .map((name) => {
      const words = icons.words[name.replace(FILLED, '')] ?? '';
      return { name, at: wanted === '' ? 0 : rank(name, words, wanted) };
    })
    .filter(({ at }) => at <= FOUND)
    .sort((a, b) => a.at - b.at)
    .map(({ name }) => PREFIX + name);
}
