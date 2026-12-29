import { loadLocalePref } from '@kromatv/client';
import { deviceLanguageTags } from '@kromatv/i18n/locales';

const CACHE = 'kroma-looks';
const MOST_KEPT = 12;
const READER = 'x-reader';
const DRAWN_FOR = 'x-drawn-for';

const pageInUse = () => location.pathname + location.search;

const drawnFor = (sheet: string) =>
  [sheet, innerWidth, loadLocalePref(), ...deviceLanguageTags()].join(' ');

/** What a page looked like when it was last here. */
export interface KeptLook {
  /** Its markup, with the rules it is drawn by. */
  html: string;
  /** The account it was drawn for. */
  reader: string;
  /** The address of the style sheet it was drawn with. */
  sheet: string;
}

/** The look this browser kept of the page in use, or null when it has none drawn
 *  with `sheet`, at this width and in this language. */
export async function lookHere(sheet: string): Promise<KeptLook | null> {
  const kept = await (await caches.open(CACHE)).match(pageInUse());
  if (kept?.headers.get(DRAWN_FOR) !== drawnFor(sheet)) {
    return null;
  }
  return { reader: String(kept.headers.get(READER)), html: await kept.text(), sheet };
}

/** Keeps `look` for the next visit of the page in use, and the latest few in all. */
export async function putLook({ reader, html, sheet }: KeptLook): Promise<void> {
  const page = pageInUse();
  const headers = { [READER]: reader, [DRAWN_FOR]: drawnFor(sheet) };
  const cache = await caches.open(CACHE);
  await cache.put(page, new Response(html, { headers }));
  const held = await cache.keys();
  await Promise.all(held.slice(0, -MOST_KEPT).map((old) => cache.delete(old)));
}

/** Forgets the look of every page, whoever it was drawn for. */
export async function forgetLooks(): Promise<void> {
  await globalThis.caches?.delete(CACHE);
}
