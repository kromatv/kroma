import { notice, summary } from '../github/actions';
import { oneByOne } from '../one-by-one';
import { root } from '../root';
import { type AscEditor, ascClient } from '../testflight/asc-client';
import { readAscKey } from '../testflight/asc-token';
import { appId } from '../testflight/beta-groups';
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
import { openVersion, putSubtitle, putTexts } from './texts';

const USAGE = 'usage: bun run ci app-store check|send';
const FOLDERS: readonly PlatformFolder[] = ['ios', 'tvos'];

interface Page {
  locale: string;
  platform: PlatformFolder;
  texts: PageTexts;
  shots: Map<string, Shot[]>;
}

const readPages = (platform: PlatformFolder): Page[] =>
  locales(root).map((locale) => ({
    locale,
    platform,
    texts: readTexts(root, locale, platform),
    shots: readShots(root, locale, platform),
  }));

function readListing() {
  return {
    pages: FOLDERS.map((platform) => ({ platform, pages: readPages(platform) })),
    subtitles: locales(root).map((locale) => ({ locale, subtitle: readSubtitle(root, locale) })),
  };
}

const pictures = (page: Page) => [...page.shots.values()].flat().length;

async function sendPlatform(
  asc: AscEditor,
  app: string,
  listing: { platform: PlatformFolder; pages: Page[] },
): Promise<string[]> {
  const version = await openVersion(asc, app, listing.platform);
  if (!version) {
    return [`| ${listing.platform} | no version open for changes | | |`];
  }
  return oneByOne(listing.pages, async (page) => {
    const id = await putTexts(asc, version.id, page);
    const sent = await putShots(asc, id, { wanted: page.shots });
    return `| ${listing.platform} | ${version.name} | ${page.locale} | ${sent} of ${pictures(page)} |`;
  });
}

function check(): void {
  const rows = readListing().pages.flatMap(({ platform, pages }) =>
    pages.map((p) => `| ${platform} | ${p.locale} | ${pictures(p)} |`),
  );
  summary(['| platform | language | pictures |', '|---|---|---|', ...rows, ''].join('\n'));
}

async function send(): Promise<void> {
  const listing = readListing();
  const key = readAscKey();
  if (!key) {
    notice('No App Store Connect key, so the listing is not sent.');
    return;
  }
  const asc = ascClient(key);
  const app = await appId(asc);
  const lines = await oneByOne(listing.subtitles, async (line) => {
    const done = await putSubtitle(asc, app, line);
    return `- Subtitle, ${line.locale}: ${done ? line.subtitle : 'no page open for changes'}`;
  });
  const rows = await oneByOne(listing.pages, (platform) => sendPlatform(asc, app, platform));
  const head = ['| platform | version | language | pictures sent |', '|---|---|---|---|'];
  const table = [...head, ...rows.flat()];
  summary(['### App Store listing', '', ...lines, '', ...table, ''].join('\n'));
}

const VERBS = new Map<string, () => Promise<void> | void>([
  ['check', check],
  ['send', send],
]);

/** `bun run ci app-store`: the App Store page, from `fastlane/metadata/apple` to App Store Connect. */
export async function main(argv: string[]): Promise<void> {
  const run = VERBS.get(argv[0] ?? '');
  if (!run) {
    throw new Error(USAGE);
  }
  await run();
}
