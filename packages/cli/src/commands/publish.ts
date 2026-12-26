import { join } from 'node:path';
import type { Catalog } from '../bundle/catalog';
import { type Bundle, readBundles } from '../bundle/read';
import { findProjects } from '../project';
import { publishedCatalog, registryFiles } from '../publish/documents';
import { type GitHub, restGitHub } from '../publish/github';
import { type Home, homeOf } from '../publish/home';
import { resolveRepo, resolveToken } from '../publish/origin';
import { type Checked, checkRelease } from '../publish/release-check';
import { localSigner, type Signer, type SignerSource, signingKeyPath } from '../publish/signing';
import { describeStep, releaseSteps, runSteps, type Step } from '../publish/steps';
import { buildCommand } from './build';
import { resolveDir } from './registry';
import { decide } from './release-decision';

const COMMUNITY_GUIDE =
  'https://github.com/kromatv/kroma/blob/main/docs/modules/publishing.md#list-it-on-moduleskromatv';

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
  signer: SignerSource;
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
  signer: localSigner,
};

async function connect(options: PublishOptions, cwd: string, deps: PublishDeps) {
  const repo = await deps.repo(options.repo, cwd);
  const token = await deps.token(cwd);
  if (!token && !options.dryRun) {
    throw new Error('kroma publish needs a GitHub token: run `gh auth login`, or set GH_TOKEN');
  }
  return deps.connect(repo, token);
}

function signerFor(options: PublishOptions, source: SignerSource): Signer | null {
  const loaded = source.load();
  if (loaded || options.dryRun) {
    return loaded;
  }
  const created = source.create();
  console.log(`\ncreated your signing key ${created.publicKey} at ${created.from}`);
  console.log(
    '  keep it safe: a server that installed a module signed by it takes only versions signed by it',
  );
  return created;
}

function signedChecks(checked: readonly Checked[], signer: Signer | null): Checked[] {
  return checked.map((c) => (signer ? { ...c, bundle: signer.sign(c.bundle) } : c));
}

function bundlesFor(options: PublishOptions, cwd: string, deps: PublishDeps) {
  if (options.from) {
    return Promise.resolve(readBundles(resolveDir(options.from, 'dist/modules', cwd)));
  }
  return deps.build(options.dirs, cwd);
}

function keyChanges(checked: readonly Checked[], published: Catalog): string[] {
  const keys = new Map(published.modules.map((m) => [m.id, m.artifacts[0]?.signature?.publicKey]));
  return checked.flatMap(({ bundle }) => {
    const before = keys.get(bundle.manifest.id);
    const now = bundle.signature?.publicKey;
    if (!before || !now || before === now) {
      return [];
    }
    return [
      `${bundle.manifest.id} is published signed by ${before}, and this run signs with ${now}: a server that installed it refuses a version signed by another key. Sign with the first key (KROMA_SIGNING_KEY or ${signingKeyPath()})`,
    ];
  });
}

async function refusals(checked: readonly Checked[], gh: GitHub, branch: string) {
  const published = await publishedCatalog(gh, branch);
  const bundles = checked.map((c) => c.bundle);
  const decided = decide(bundles, published, { repo: gh.repo, now: new Date().toISOString() });
  const conflicts = checked.flatMap((c) => (c.conflict ? [c.conflict] : []));
  const refused = [...conflicts, ...keyChanges(checked, published), ...decided.stale];
  return { decided, refused: [...refused, ...decided.errors] };
}

async function plan(gh: GitHub, checked: readonly Checked[], home: Home) {
  const { branch } = home;
  const { decided, refused } = await refusals(checked, gh, branch);
  if (refused.length > 0) {
    return { refused, steps: [] };
  }
  const files = await registryFiles(gh, home, decided.catalog);
  const tags = checked.filter((c) => c.upload).map((c) => c.tag);
  const message = tags.length > 0 ? `Publish ${tags.join(', ')}` : 'Refresh the registry';
  const steps: Step[] = [
    ...checked.flatMap((c) => releaseSteps(c, home.address)),
    { kind: 'commit', change: { branch, files, message } },
  ];
  return { refused, steps };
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

function printDryRun(steps: readonly Step[], gh: GitHub, { address }: Home): number {
  steps.forEach((step) => console.log(`  ${describeStep(step, gh.repo)}`));
  console.log(`\n--dry-run: nothing was released or pushed. The registry would be ${address}`);
  return 0;
}

function signingLine(signer: Signer | null, source: SignerSource): string {
  return signer
    ? `  sign every bundle with ${signer.publicKey} (${signer.from})`
    : `  create a signing key at ${source.path} and sign every bundle with it`;
}

function printPublished({ address, base }: Home, signer: Signer | null): number {
  const file = `${base}/registry.json`;
  console.log(`\nregistry: ${address}\n  add it under Admin > Modules > Registries`);
  if (file !== address) {
    console.log(`  on a KROMA before 0.1.41, add ${file} instead`);
  }
  if (signer) {
    console.log(`  signed with ${signer.publicKey}`);
    console.log('  write that key in your README, so an operator can compare it');
  }
  console.log(`  list it on modules.kroma.tv: ${COMMUNITY_GUIDE}`);
  return 0;
}

/**
 * `kroma publish`: builds the module, signs each bundle with the author's key,
 * releases it on its own `<id>@<version>` tag of the author's GitHub
 * repository, commits the registry documents to a branch of it, and prints the
 * address an operator adds under Admin > Modules > Registries: the repository's
 * own. A version already released with other content is refused. `--dry-run`
 * reads and plans everything and writes nothing.
 */
export async function publishCommand(
  options: PublishOptions,
  deps: PublishDeps = realDeps,
): Promise<number> {
  const cwd = options.cwd ?? process.cwd();
  const gh = await connect(options, cwd, deps);
  const home = await homeOf(gh, options.branch);
  const signer = signerFor(options, deps.signer);
  const bundles = await bundlesFor(options, cwd, deps);
  if (bundles.length === 0) {
    throw new Error('no module to publish');
  }
  const checked = signedChecks(await Promise.all(bundles.map((b) => checkRelease(gh, b))), signer);
  const { refused, steps } = await plan(gh, checked, home);
  if (refused.length > 0) {
    return printRefused(refused);
  }
  console.log(`\npublish to github.com/${gh.repo}`);
  printUnchanged(checked);
  if (options.dryRun) {
    console.log(signingLine(signer, deps.signer));
    return printDryRun(steps, gh, home);
  }
  await runSteps(gh, steps);
  return printPublished(home, signer);
}
