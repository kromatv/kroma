import { parseArgs } from 'node:util';
import { notice, summary } from '../github/actions';
import { oneByOne } from '../one-by-one';
import { type AscEditor, ascClient } from '../testflight/asc-client';
import { readAscKey } from '../testflight/asc-token';
import { appId } from '../testflight/beta-groups';
import { runVerb, type Verb } from '../verbs';
import type { PlatformFolder } from './listing';
import { FOLDERS, type Page, pictures, putPages, putSubtitles, readPages } from './pages';
import { submitRelease } from './submit';
import { openVersion } from './versions';

const USAGE = [
  'usage: bun run ci app-store check|send',
  '       bun run ci app-store submit --version <x.y.z> --build <n>',
].join('\n');

interface Listing {
  platform: PlatformFolder;
  pages: Page[];
}

const readListing = (): Listing[] =>
  FOLDERS.map((platform) => ({ platform, pages: readPages(platform) }));

async function sendPlatform(asc: AscEditor, app: string, listing: Listing): Promise<string[]> {
  const { platform, pages } = listing;
  const version = await openVersion(asc, { app, platform });
  if (!version) {
    return [`| ${platform} | no version open for changes | | |`];
  }
  const sent = await putPages(asc, version.id, pages);
  return sent.map((row) => `| ${platform} | ${version.name} | ${row} |`);
}

function check(): void {
  const rows = readListing().flatMap(({ platform, pages }) =>
    pages.map((p) => `| ${platform} | ${p.locale} | ${pictures(p)} |`),
  );
  summary(['| platform | language | pictures |', '|---|---|---|', ...rows, ''].join('\n'));
}

function connect(): AscEditor | null {
  const key = readAscKey();
  if (!key) {
    notice('No App Store Connect key, so nothing is sent.');
    return null;
  }
  return ascClient(key);
}

async function send(): Promise<void> {
  const listing = readListing();
  const asc = connect();
  if (!asc) {
    return;
  }
  const app = await appId(asc);
  const lines = await putSubtitles(asc, app);
  const rows = await oneByOne(listing, (platform) => sendPlatform(asc, app, platform));
  const head = ['| platform | version | language | pictures sent |', '|---|---|---|---|'];
  const table = [...head, ...rows.flat()];
  summary(['### App Store listing', '', ...lines, '', ...table, ''].join('\n'));
}

async function submit(argv: string[]): Promise<void> {
  const text = { type: 'string' } as const;
  const options = { version: text, build: text };
  const { version, build } = parseArgs({ args: argv, options }).values;
  if (!version || !build) {
    throw new Error(USAGE);
  }
  const asc = connect();
  if (!asc) {
    throw new Error('A submission to App Review needs an App Store Connect key.');
  }
  const { rows, refused } = await submitRelease(asc, await appId(asc), { version, build });
  const head = ['### App Store', '', '| platform | version | |', '|---|---|---|'];
  summary([...head, ...rows, ''].join('\n'));
  if (refused.length > 0) {
    throw new Error(refused.join('\n'));
  }
}

const VERBS = new Map<string, Verb>([
  ['check', check],
  ['send', send],
  ['submit', submit],
]);

/** `bun run ci app-store`: the App Store page from `fastlane/metadata/apple`, and a release on its way to App Review. */
export async function main(argv: string[]): Promise<void> {
  await runVerb(VERBS, USAGE, argv);
}
