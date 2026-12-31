import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { $ } from 'bun';
import { summary, warning } from '../github/actions';
import { feed, signedBundles } from './desktop-feed';

const USAGE =
  'usage: bun run ci desktop-feed publish --tag T --version V --sha SHA [--platform P ...] [--title T] [--notes N] [--attach FILE ...] [--dry-run] <dir>';

const ATTEMPTS = 5;
const BACKOFF_MS = 5000;

interface Rolling {
  tag: string;
  sha: string;
  title: string;
  notes: string;
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function repository(): string {
  const repo = process.env.GH_REPO ?? process.env.GITHUB_REPOSITORY;
  if (!repo) {
    throw new Error('GH_REPO is not set');
  }
  return repo;
}

async function replaced(tag: string, staging: string): Promise<boolean> {
  const staged = await $`gh release view ${staging}`.quiet().nothrow();
  if (staged.exitCode === 0) {
    await $`gh release delete ${tag} --cleanup-tag --yes`.quiet().nothrow();
  }
  const live =
    await $`gh release edit ${staging} --tag ${tag} --draft=false --prerelease --latest=false`.nothrow();
  return live.exitCode === 0;
}

async function goLive(tag: string, staging: string, attempt = 1): Promise<void> {
  if (await replaced(tag, staging)) {
    return;
  }
  if (attempt === ATTEMPTS) {
    throw new Error(`${tag} serves no update: its files wait on the draft ${staging}`);
  }
  warning(`attempt ${attempt} to put ${staging} live as ${tag} failed`);
  await delay(BACKOFF_MS * attempt);
  await goLive(tag, staging, attempt + 1);
}

async function swap({ tag, sha, title, notes }: Rolling, uploads: string[]): Promise<void> {
  const staging = `${tag}-staging`;
  await $`gh release delete ${staging} --cleanup-tag --yes`.quiet().nothrow();
  await $`gh release create ${staging} --draft --prerelease --target ${sha} --title ${title} --notes ${notes}`;
  await $`gh release upload ${staging} ${uploads}`;
  await goLive(tag, staging);
}

export async function main(argv: string[]): Promise<void> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      tag: { type: 'string' },
      version: { type: 'string' },
      sha: { type: 'string' },
      platform: { type: 'string', multiple: true },
      title: { type: 'string', default: 'KROMA desktop (auto-update)' },
      notes: { type: 'string' },
      attach: { type: 'string', multiple: true, default: [] },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  const [verb, dir] = positionals;
  const { tag, version, sha } = values;
  if (verb !== 'publish' || !dir || !tag || !version || !sha) {
    throw new Error(USAGE);
  }

  const pairs = signedBundles(filesUnder(dir));
  const bundles = pairs.map(({ bundle, sig }) => ({
    name: bundle,
    signature: readFileSync(sig, 'utf8'),
  }));
  const baseUrl = `https://github.com/${repository()}/releases/download/${tag}`;
  const latest = feed(
    bundles,
    { version, notes: `KROMA ${version}`, baseUrl, pubDate: new Date() },
    values.platform,
  );
  const json = `${JSON.stringify(latest, null, 2)}\n`;

  if (values['dry-run']) {
    console.log(json);
    return;
  }

  const out = join(mkdtempSync(join(tmpdir(), 'kroma-feed-')), 'latest.json');
  writeFileSync(out, json);
  const uploads = [...pairs.flatMap(({ bundle, sig }) => [bundle, sig]), out, ...values.attach];
  const notes =
    values.notes ?? `Self-update feed for KROMA ${version}: the bytes of the promoted candidate.`;
  await swap({ tag, sha, title: values.title, notes }, uploads);

  const keys = Object.keys(latest.platforms).sort((a, b) => a.localeCompare(b));
  summary(`**${tag}** serves ${version}: ${keys.join(', ')}`);
}
