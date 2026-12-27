import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { notice, setOutput, summary } from '../github/actions';
import { storeNotes } from '../release/store-notes';
import { root } from '../root';
import { runVerb, type Verb } from '../verbs';
import { type Play, playClient } from './play-client';
import { playToken, readPlayAccount } from './play-token';
import { PRODUCTION, release, type StoreBundle, underReview } from './production';
import { signedWith, unnamedKeys } from './signing-key';

const USAGE = [
  'usage: bun run ci play-store release --version <x.y.z> --mobile <aab> --mobile-code <n>',
  '                                     --tv <aab> --tv-code <n>',
  '       bun run ci play-store reviewing',
  '       bun run ci play-store app-links',
].join('\n');

const ASSET_LINKS = 'apps/open/public/.well-known/assetlinks.json';

async function connect(): Promise<Play | null> {
  const account = readPlayAccount();
  if (!account) {
    notice('No Google Play service account, so Google Play is left alone.');
    return null;
  }
  return playClient(await playToken(account));
}

const Flags = z.object({
  version: z.string().nonempty(),
  mobile: z.string().nonempty(),
  'mobile-code': z.coerce.number().int().positive(),
  tv: z.string().nonempty(),
  'tv-code': z.coerce.number().int().positive(),
});

function readFlags(argv: string[]): z.infer<typeof Flags> {
  const options = Object.fromEntries(
    Object.keys(Flags.shape).map((name) => [name, { type: 'string' } as const]),
  );
  const flags = Flags.safeParse(parseArgs({ args: argv, options }).values);
  if (!flags.success) {
    throw new Error(USAGE);
  }
  return flags.data;
}

function readBundles(argv: string[]): StoreBundle[] {
  const flags = readFlags(argv);
  return [
    {
      track: PRODUCTION.phone,
      versionCode: flags['mobile-code'],
      file: flags.mobile,
      name: `KROMA ${flags.version} mobile`,
      notes: storeNotes(root, flags.version, 'phone'),
    },
    {
      track: PRODUCTION.tv,
      versionCode: flags['tv-code'],
      file: flags.tv,
      name: `KROMA ${flags.version} Android TV`,
      notes: storeNotes(root, flags.version, 'tv'),
    },
  ];
}

async function releaseBundles(argv: string[]): Promise<void> {
  const bundles = readBundles(argv);
  const play = await connect();
  if (!play) {
    throw new Error('A public release on Google Play needs PLAY_SERVICE_ACCOUNT_JSON.');
  }
  await release(play, bundles);
  const rows = bundles.map((b) => `| ${b.track} | ${b.name} | ${b.versionCode} |`);
  const head = ['### Google Play', '', '| track | release | version code |', '|---|---|---|'];
  summary([...head, ...rows, '', "Everyone has it once Google's review is over.", ''].join('\n'));
}

async function reviewing(): Promise<void> {
  const play = await connect();
  const answers = play
    ? await Promise.all(Object.values(PRODUCTION).map((track) => underReview(play, track)))
    : [];
  const waits = answers.includes(true);
  if (waits) {
    notice('Google still reviews a public release, so the testing tracks wait for a later push.');
  }
  setOutput('reviewing', waits);
}

async function appLinks(): Promise<void> {
  const play = await connect();
  if (!play) {
    return;
  }
  const signed = await signedWith(play, 'internal');
  const unnamed = unnamedKeys(join(root, ASSET_LINKS), signed);
  if (unnamed.length > 0) {
    throw new Error(
      `${ASSET_LINKS} leaves out a key Google Play signs with: ${unnamed.join(', ')}`,
    );
  }
  notice(`open.kroma.tv names every key Google Play signs with: ${signed.join(', ')}`);
}

const VERBS = new Map<string, Verb>([
  ['release', releaseBundles],
  ['reviewing', reviewing],
  ['app-links', appLinks],
]);

/** `bun run ci play-store`: the public tracks of Google Play, for the phone and the television. */
export async function main(argv: string[]): Promise<void> {
  await runVerb(VERBS, USAGE, argv);
}
