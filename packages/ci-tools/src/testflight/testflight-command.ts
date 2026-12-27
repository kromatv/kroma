import { parseArgs } from 'node:util';
import { notice, setOutput, summary, warning } from '../github/actions';
import { changedFiles } from '../github/changed-files';
import { readRepo } from '../github/event';
import { runVerb, type Verb } from '../verbs';
import { type Asc, ascClient } from './asc-client';
import { readAscKey } from './asc-token';
import {
  APPS,
  appInputs,
  type Platform,
  reaching,
  readWorkspaces,
  type TestFlightApp,
} from './app-inputs';
import { appId, type BetaGroup, type GroupWanted, resolveGroup } from './beta-groups';
import { type Delivery, feed, settled } from './distribute';
import { lastUpload } from './last-upload';
import { crashesReport, testerCrashes } from './tester-crashes';
import { uploadFate } from './upload-fate';

const PLATFORMS: readonly Platform[] = ['IOS', 'TV_OS'];
const WAIT_MINUTES = 45;
const DAY_MS = 86_400_000;

const USAGE = [
  'usage: bun run ci testflight changed --app mobile|appletv',
  '       bun run ci testflight feed (--group <name> [--create] | --link <public link id>)',
  '                                  [--settle]',
  '       bun run ci testflight crashes [--days <n, default 7>]',
].join('\n');

const isApp = (name: string | undefined): name is keyof typeof APPS =>
  name !== undefined && name in APPS;

async function filesSince(since: string | null): Promise<string[] | 'all'> {
  if (!since) {
    return 'all';
  }
  const head = process.env.GITHUB_SHA ?? 'HEAD';
  return changedFiles({ kind: 'push', before: since, after: head }, readRepo, since);
}

function report(app: TestFlightApp, since: string | null, hits: string[] | 'all'): void {
  const from = since
    ? `since ${since.slice(0, 9)}, its last TestFlight build`
    : 'with no earlier upload found';
  if (hits !== 'all' && hits.length === 0) {
    summary(`${app.workspace} is unchanged ${from}, so nothing goes to TestFlight.\n`);
    return;
  }
  const listed = hits === 'all' ? '- every file' : hits.slice(0, 20).map((f) => `- \`${f}\``);
  summary([`${app.workspace} changed ${from}:`, '', ...[listed].flat(), ''].join('\n'));
}

async function changed(argv: string[]): Promise<void> {
  const { values } = parseArgs({ args: argv, options: { app: { type: 'string' } } });
  if (!isApp(values.app)) {
    throw new Error(USAGE);
  }
  const app = APPS[values.app];
  const since = await lastUpload(readRepo(), app.job);
  const hits = reaching(await filesSince(since), appInputs(app, readWorkspaces()));
  setOutput('changed', hits === 'all' || hits.length > 0);
  report(app, since, hits);
}

function wantedGroup(values: { group?: string; link?: string }): GroupWanted {
  if (values.group && !values.link) {
    return { name: values.group };
  }
  if (values.link && !values.group) {
    return { link: values.link };
  }
  throw new Error(USAGE);
}

function row(d: Delivery): string {
  if (d.build === null) {
    return `| ${d.platform} | none | | |`;
  }
  const group = d.added ? 'added' : 'already there';
  return `| ${d.platform} | ${d.build} | ${group} | ${d.review}, ${d.state ?? '?'} |`;
}

function table(group: BetaGroup, deliveries: Delivery[]): string {
  const link = group.attributes.publicLink ?? 'no public link';
  const head = [`### TestFlight: ${group.attributes.name} (${link})`, ''];
  const columns = ['| platform | build | group | review |', '|---|---|---|---|'];
  return [...head, ...columns, ...deliveries.map(row), ''].join('\n');
}

function tell(text: string): void {
  console.log(text);
  summary(text);
}

async function failOnRefusal(asc: Asc, app: string): Promise<void> {
  const fates = await Promise.all(PLATFORMS.map((platform) => uploadFate(asc, app, platform)));
  const rows = fates.map((fate) => `| ${fate.platform} | ${fate.upload} | ${fate.build} |`);
  tell(
    ['| Platform | Newest upload | Newest build |', '| --- | --- | --- |', ...rows, ''].join('\n'),
  );
  const refusals = fates.flatMap((fate) => fate.refusal ?? []);
  if (refusals.length > 0) {
    throw new Error(refusals.join('\n'));
  }
}

async function feedGroup(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      group: { type: 'string' },
      link: { type: 'string' },
      create: { type: 'boolean', default: false },
      settle: { type: 'boolean', default: false },
    },
  });
  const wanted = wantedGroup(values);
  const key = readAscKey();
  if (!key) {
    notice('No App Store Connect key, so no TestFlight group is fed.');
    return;
  }
  const asc = ascClient(key);
  const app = await appId(asc);
  const group = await resolveGroup(asc, app, { wanted, create: values.create });
  if (values.settle && !(await settled(asc, app, Date.now() + WAIT_MINUTES * 60_000))) {
    warning(
      `Apple was still processing a build after ${WAIT_MINUTES} minutes; the newest processed one goes out`,
    );
  }
  const deliveries = await Promise.all(
    PLATFORMS.map((platform) => feed(asc, { app, group }, platform)),
  );
  tell(table(group, deliveries));
  await failOnRefusal(asc, app);
}

async function crashes(argv: string[]): Promise<void> {
  const { values } = parseArgs({ args: argv, options: { days: { type: 'string', default: '7' } } });
  const days = Number(values.days);
  if (!Number.isInteger(days) || days < 1) {
    throw new Error(USAGE);
  }
  const key = readAscKey();
  if (!key) {
    notice('No App Store Connect key, so no crash is read.');
    return;
  }
  const asc = ascClient(key);
  const found = await testerCrashes(asc, await appId(asc), Date.now() - days * DAY_MS);
  tell(crashesReport(found, days));
}

const VERBS = new Map<string, Verb>([
  ['changed', changed],
  ['feed', feedGroup],
  ['crashes', crashes],
]);

/** `bun run ci testflight`: whether an Apple app changed, feeding a TestFlight group, and the crashes testers shared. */
export async function main(argv: string[]): Promise<void> {
  await runVerb(VERBS, USAGE, argv);
}
