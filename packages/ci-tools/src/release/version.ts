import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setOutput } from '../github/actions';
import { filesSince, heading } from './history';
import { hotfixVersion, lineOf } from './hotfix';
import { root } from '../root';

type Channel = 'stable' | 'candidate' | 'none';

interface Resolved {
  version: string;
  /** What the TV manifests and Apple take: `0.1.39` for `0.1.39-rc1`. */
  triplet: string;
  channel: Channel;
  /** Minutes since 2020: the stores compare it, so it only goes up. */
  build: number;
  canary: string;
}

export interface Context {
  event: string;
  refType: string | undefined;
  refName: string | undefined;
  input: string | undefined;
  targets: string | undefined;
  heading: string;
  now: Date;
}

const EPOCH_2020 = Date.UTC(2020, 0, 1);

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** The build number a moment maps to; strictly increasing, one per minute. */
export const buildNumber = (now: Date) => Math.floor((now.getTime() - EPOCH_2020) / 60_000);

function releasesTag(ctx: Context): boolean {
  const packages = ctx.event === 'workflow_dispatch' && ctx.targets === 'packages';
  return ctx.refType === 'tag' && (ctx.event === 'push' || packages);
}

function tagVersion(refName: string | undefined): string {
  if (!refName?.startsWith('v')) {
    throw new Error(`tag '${refName}' is not vX.Y.Z`);
  }
  return refName.slice(1);
}

/**
 * The one version a run stamps on everything it builds, and the channel it
 * is for. A tag push is a stable release of that tag, and so is a dispatch of
 * `packages` at a tag, which is how `deploy.yml` publishes the npm packages
 * once it has made one; a push to main or to a release branch builds the version
 * it is heading for as a candidate, which `deploy.yml` promotes byte for byte;
 * any other dispatch builds whatever it was asked for, that same version by
 * default, and publishes nothing.
 */
export function resolveVersion(ctx: Context): Resolved {
  let version: string;
  let channel: Channel;
  if (releasesTag(ctx)) {
    version = tagVersion(ctx.refName);
    channel = 'stable';
  } else if (ctx.event === 'push') {
    version = ctx.heading;
    channel = 'candidate';
  } else {
    version = ctx.input || ctx.heading;
    channel = 'none';
  }
  if (!SEMVER.test(version)) {
    throw new Error(`version '${version}' is not X.Y.Z or X.Y.Z-prerelease`);
  }
  const triplet = version.split('-')[0] ?? version;
  const build = buildNumber(ctx.now);
  return { version, triplet, channel, build, canary: `${triplet}-canary.${build}` };
}

function manifestVersion(): string {
  const toml = readFileSync(join(root, 'server/Cargo.toml'), 'utf8');
  const version = /^version\s*=\s*"([^"]+)"/m.exec(toml)?.[1];
  if (!version) {
    throw new Error('server/Cargo.toml carries no version');
  }
  return version;
}

function headingOf(branch: string | undefined): string {
  const line = lineOf(branch);
  const { last, commits, version } = heading();
  if (line === null) {
    return version ?? manifestVersion();
  }
  return hotfixVersion(line, { last, commits, files: last ? filesSince(`v${last}`) : [] });
}

export function main(argv: string[]): void {
  const { values } = parseArgs({
    args: argv,
    options: { input: { type: 'string', default: process.env.VERSION_INPUT ?? '' } },
  });
  const resolved = resolveVersion({
    event: process.env.GITHUB_EVENT_NAME ?? 'local',
    refType: process.env.GITHUB_REF_TYPE,
    refName: process.env.GITHUB_REF_NAME,
    input: values.input,
    targets: process.env.TARGETS_INPUT,
    heading: headingOf(process.env.GITHUB_REF_NAME),
    now: new Date(),
  });
  for (const [key, value] of Object.entries(resolved)) {
    setOutput(key, value);
  }
  console.log(
    `Version: ${resolved.version} (TV manifests: ${resolved.triplet}, channel: ${resolved.channel}, build: ${resolved.build})`,
  );
}
