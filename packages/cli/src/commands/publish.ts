import { join } from 'node:path';
import { type Bundle, readBundles } from '../bundle/read';
import { findProjects } from '../project';
import { type GitHub, restGitHub } from '../publish/github';
import { resolveRepo, resolveToken } from '../publish/origin';
import { pagesFiles, pagesTarget, publishedCatalog } from '../publish/pages';
import { type Checked, checkRelease } from '../publish/release-check';
import { describeStep, releaseSteps, runSteps, type Step } from '../publish/steps';
import { buildCommand } from './build';
import { resolveDir } from './registry';
import { decide } from './release';

const COMMUNITY_GUIDE =
  'https://github.com/kromatv/kroma/blob/main/modules/README.md#list-it-on-moduleskromatv';

export interface PublishOptions {
  dirs: readonly string[];
  repo?: string;
  branch?: string;
  from?: string;
  dryRun?: boolean;
  cwd?: string;
}

/** What `kroma publish` reaches outside the process, so a test can stand in for it. */
export interface PublishDeps {
  build: (dirs: readonly string[], cwd: string) => Promise<Bundle[]>;
  repo: (given: string | undefined, cwd: string) => Promise<string>;
  token: (cwd: string) => Promise<string | undefined>;
  connect: (repo: string, token: string | undefined) => GitHub;
}

async function buildHere(dirs: readonly string[], cwd: string): Promise<Bundle[]> {
  const ids = new Set(findProjects(dirs, cwd).map((p) => p.manifest.id));
  if ((await buildCommand({ dirs, cwd })) !== 0) {
    throw new Error('the build failed, nothing was published');
  }
  return readBundles(join(cwd, 'dist', 'modules')).filter((b) => ids.has(b.manifest.id));
}

const realDeps: PublishDeps = {
  build: buildHere,
  repo: resolveRepo,
  token: resolveToken,
  connect: (repo, token) => restGitHub({ repo, token }),
};

async function connect(options: PublishOptions, cwd: string, deps: PublishDeps) {
  const repo = await deps.repo(options.repo, cwd);
  const token = await deps.token(cwd);
  if (!token && !options.dryRun) {
    throw new Error('kroma publish needs a GitHub token: run `gh auth login`, or set GH_TOKEN');
  }
  return deps.connect(repo, token);
}

function bundlesFor(options: PublishOptions, cwd: string, deps: PublishDeps) {
  if (options.from) {
    return Promise.resolve(readBundles(resolveDir(options.from, 'dist/modules', cwd)));
  }
  return deps.build(options.dirs, cwd);
}

async function refusals(checked: readonly Checked[], gh: GitHub, branch: string) {
  const published = await publishedCatalog(gh, branch);
  const bundles = checked.map((c) => c.bundle);
  const decided = decide(bundles, published, gh.repo, new Date().toISOString());
  const conflicts = checked.flatMap((c) => (c.conflict ? [c.conflict] : []));
  return { decided, refused: [...conflicts, ...decided.stale, ...decided.errors] };
}

async function plan(gh: GitHub, checked: readonly Checked[], branch: string) {
  const { decided, refused } = await refusals(checked, gh, branch);
  if (refused.length > 0) {
    return { refused, steps: [], registry: '' };
  }
  const target = await pagesTarget(gh, branch);
  const registry = `${target.base}/registry.json`;
  const files = await pagesFiles(gh, { branch, base: target.base }, decided.catalog);
  const tags = checked.filter((c) => c.upload).map((c) => c.tag);
  const message = tags.length > 0 ? `Publish ${tags.join(', ')}` : 'Refresh the registry';
  const steps: Step[] = [
    ...checked.flatMap((c) => releaseSteps(c, registry)),
    { kind: 'commit', change: { branch, files, message } },
    ...(target.enable ? [{ kind: 'pages', branch } as const] : []),
  ];
  return { refused, steps, registry };
}

function printRefused(refused: readonly string[]): number {
  console.error(`\n${refused.length} module(s) cannot be published:\n`);
  for (const reason of refused) {
    console.error(`  x ${reason}\n`);
  }
  return 1;
}

function printUnchanged(checked: readonly Checked[]): void {
  for (const c of checked.filter((one) => !one.upload)) {
    console.log(`  released ${c.tag} (already, same content)`);
  }
}

/**
 * `kroma publish`: builds the module, releases each bundle on its own
 * `<id>@<version>` tag of the author's GitHub repository, commits the registry
 * documents to the Pages branch, and prints the URL an operator adds under
 * Admin > Modules > Registries. A version already released with other content
 * is refused. `--dry-run` reads and plans everything and writes nothing.
 */
export async function publishCommand(
  options: PublishOptions,
  deps: PublishDeps = realDeps,
): Promise<number> {
  const cwd = options.cwd ?? process.cwd();
  const branch = options.branch ?? 'gh-pages';
  const gh = await connect(options, cwd, deps);
  const bundles = await bundlesFor(options, cwd, deps);
  if (bundles.length === 0) {
    throw new Error('no module to publish');
  }
  const checked = await Promise.all(bundles.map((b) => checkRelease(gh, b)));
  const { refused, steps, registry } = await plan(gh, checked, branch);
  if (refused.length > 0) {
    return printRefused(refused);
  }
  console.log(`\npublish to github.com/${gh.repo}`);
  printUnchanged(checked);
  if (options.dryRun) {
    steps.forEach((step) => console.log(`  ${describeStep(step, gh.repo)}`));
    console.log(`\n--dry-run: nothing was released or pushed. The registry would be ${registry}`);
    return 0;
  }
  await runSteps(gh, steps);
  console.log(`\nregistry: ${registry}\n  add it under Admin > Modules > Registries`);
  console.log(`  list it on modules.kroma.tv: ${COMMUNITY_GUIDE}`);
  return 0;
}
