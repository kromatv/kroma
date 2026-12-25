import { oneByOne } from '../one-by-one';
import type { StoreNote } from '../release/store-notes';
import { root } from '../root';
import type { AscEditor } from '../testflight/asc-client';
import {
  locales,
  type PageTexts,
  type PlatformFolder,
  readShots,
  readSubtitle,
  readTexts,
  type Shot,
} from './listing';
import { putShots } from './shots';
import { putSubtitle, putTexts } from './texts';

/** The platforms the listing has a page for. */
export const FOLDERS: readonly PlatformFolder[] = ['ios', 'tvos'];

/** One platform's page in one language, as the repository holds it. */
export interface Page {
  locale: string;
  texts: PageTexts;
  shots: Map<string, Shot[]>;
}

function textsWith(news: readonly StoreNote[], page: { locale: string; platform: PlatformFolder }) {
  const texts = readTexts(root, page.locale, page.platform);
  const whatsNew = news.find((n) => n.locale === page.locale)?.text;
  return whatsNew ? { ...texts, whatsNew } : texts;
}

/** Every language of one platform's page, with the `news` of a release in the languages that have it. */
export const readPages = (platform: PlatformFolder, news: readonly StoreNote[] = []): Page[] =>
  locales(root).map((locale) => ({
    locale,
    texts: textsWith(news, { locale, platform }),
    shots: readShots(root, locale, platform),
  }));

/** How many pictures `page` holds. */
export const pictures = (page: Page) => [...page.shots.values()].flat().length;

/** Writes `pages` on the open version `version`, and says what was sent of each. */
export async function putPages(
  asc: AscEditor,
  version: string,
  pages: readonly Page[],
): Promise<string[]> {
  return oneByOne(pages, async (page) => {
    const id = await putTexts(asc, version, page);
    const sent = await putShots(asc, id, { wanted: page.shots });
    return `${page.locale} | ${sent} of ${pictures(page)}`;
  });
}

/** Writes the line under the app's name in every language, and says what was sent. */
export async function putSubtitles(asc: AscEditor, app: string): Promise<string[]> {
  const lines = locales(root).map((locale) => ({ locale, subtitle: readSubtitle(root, locale) }));
  return oneByOne(lines, async (line) => {
    const done = await putSubtitle(asc, app, line);
    return `- Subtitle, ${line.locale}: ${done ? line.subtitle : 'no page open for changes'}`;
  });
}
