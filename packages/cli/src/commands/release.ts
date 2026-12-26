import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { foldHistory } from '@kromatv/registry';
import { readBundles } from '../bundle/read';
import { localSigner, type Signer, signerOn, type SignerSource } from '../publish/signing';
import { versions } from '../scaffold/versions';
import { DEFAULT_CATALOG, defaultHistory, loadHistory, loadPublished } from './published';
import { resolveDir } from './registry';
import { decide, type Plan } from './release-decision';
import { report } from './release-report';
import { type Published, signUnsigned } from './release-signing';
import { withoutDeleted } from './withdrawn';

export interface ReleaseOptions {
  repo?: string;
  published?: string;
  publishedHistory?: string;
  from?: string;
  out?: string;
  dryRun?: boolean;
  strict?: boolean;
  sign?: boolean;
  signPublished?: boolean;
  signer?: SignerSource;
  cwd?: string;
}

/** The plan `kroma release` writes: what `decide` says of the modules the
 *  repository has, and the ids it deleted, which leave the catalog. */
export interface ReleasePlan extends Plan {
  withdrawn: string[];
}

function repoOf({ repo = process.env.GITHUB_REPOSITORY }: ReleaseOptions): string {
  if (!repo) {
    throw new Error('--repo owner/name is required (or set GITHUB_REPOSITORY)');
  }
  return repo;
}

interface Output extends Published {
  plan: ReleasePlan;
}

function signerFor(options: ReleaseOptions): Signer | null {
  const asked = options.sign || options.signPublished;
  return asked && !options.dryRun ? signerOn(options.signer ?? localSigner) : null;
}

function packed(options: ReleaseOptions, signer: Signer | null) {
  const cwd = options.cwd ?? process.cwd();
  const bundles = readBundles(resolveDir(options.from, 'dist/modules', cwd));
  return signer ? bundles.map((bundle) => signer.sign(bundle)) : bundles;
}

function write(outDir: string, { plan, catalog, history }: Output): void {
  const files = { 'modules.json': catalog, 'history.json': history, 'plan.json': plan };
  mkdirSync(outDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(outDir, name), `${JSON.stringify(content, null, 2)}\n`);
  }
  console.log(
    `\n${plan.publish.length} release(s) to cut; catalog describes ${catalog.modules.length} module(s) -> ${outDir}`,
  );
}

function published(documents: Published, signer: Signer | null, options: ReleaseOptions) {
  return signer && options.signPublished ? signUnsigned(documents, signer) : documents;
}

/** `kroma release`: decide which packed modules publish on their own tags, and
 *  merge the catalog against what is already live, without the modules the
 *  repository deleted. Writes `modules.json`, `history.json` and `plan.json`
 *  under `--out`. `--sign` signs the bundles packed here, `--sign-published`
 *  every published one that carries no signature too. */
export async function releaseCommand(options: ReleaseOptions): Promise<number> {
  const repo = repoOf(options);
  const { cwd = process.cwd(), strict = false } = options;
  const signer = signerFor(options);
  const bundles = packed(options, signer);
  const live = await loadPublished(options.published ?? DEFAULT_CATALOG);
  const known = await loadHistory(options.publishedHistory ?? defaultHistory(repo));
  const kept = withoutDeleted(live, cwd);
  const now = new Date().toISOString();
  const decided = decide(bundles, kept.catalog, { repo, now, server: versions(cwd).server });
  const plan = { ...decided.plan, withdrawn: kept.withdrawn };
  if (!report({ ...decided, plan }, { strict })) {
    return 1;
  }
  if (options.dryRun) {
    console.log('\n--dry-run: wrote nothing');
    return 0;
  }
  const { catalog } = decided;
  const documents = { catalog, history: foldHistory(known, catalog.modules, now) };
  write(resolveDir(options.out, 'dist/registry', cwd), {
    plan,
    ...published(documents, signer, options),
  });
  return 0;
}
