import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { $ } from 'bun';
import { summary } from '../github/actions';
import { feed, signedBundles } from './desktop-feed';

const USAGE =
  'usage: bun run ci desktop-feed publish --tag T --version V --sha SHA [--platform P ... | --feed FILE] [--title T] [--notes N] [--attach FILE ...] [--dry-run] <dir>';

interface Named {
  tag: string;
  version: string;
}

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

async function swap({ tag, sha, title, notes }: Rolling, uploads: string[]): Promise<void> {
  const staging = `${tag}-staging`;
  await $`gh release delete ${staging} --cleanup-tag --yes`.quiet().nothrow();
  await $`gh release create ${staging} --draft --prerelease --target ${sha} --title ${title} --notes ${notes}`;
  await $`gh release upload ${staging} ${uploads}`;
  await $`gh release delete ${tag} --cleanup-tag --yes`.quiet().nothrow();
  await $`gh release edit ${staging} --tag ${tag} --draft=false --prerelease --latest=false`;
}

interface Files {
  json: string;
  uploads: string[];
  serves: string;
}

function written(dir: string, feedFile: string): Files {
  return {
    json: readFileSync(feedFile, 'utf8'),
    uploads: filesUnder(dir).filter((path) => resolve(path) !== resolve(feedFile)),
    serves: basename(feedFile, '.json'),
  };
}

function assembled(dir: string, { tag, version }: Named, required?: string[]): Files {
  const pairs = signedBundles(filesUnder(dir));
  const bundles = pairs.map(({ bundle, sig }) => ({
    name: bundle,
    signature: readFileSync(sig, 'utf8'),
  }));
  const baseUrl = `https://github.com/${repository()}/releases/download/${tag}`;
  const announced = { version, notes: `KROMA ${version}`, baseUrl, pubDate: new Date() };
  const latest = feed(bundles, announced, required);
  return {
    json: `${JSON.stringify(latest, null, 2)}\n`,
    uploads: pairs.flatMap(({ bundle, sig }) => [bundle, sig]),
    serves: Object.keys(latest.platforms)
      .sort((a, b) => a.localeCompare(b))
      .join(', '),
  };
}

function asked(argv: string[]) {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      tag: { type: 'string' },
      version: { type: 'string' },
      sha: { type: 'string' },
      platform: { type: 'string', multiple: true },
      feed: { type: 'string' },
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
  const notes =
    values.notes ?? `Self-update feed for KROMA ${version}: the bytes of the promoted candidate.`;
  return { ...values, dir, tag, version, sha, notes };
}

export async function main(argv: string[]): Promise<void> {
  const { dir, version, ...options } = asked(argv);
  const files = options.feed
    ? written(dir, options.feed)
    : assembled(dir, { tag: options.tag, version }, options.platform);
  if (options['dry-run']) {
    console.log(files.json);
    return;
  }

  const out = join(mkdtempSync(join(tmpdir(), 'kroma-feed-')), 'latest.json');
  writeFileSync(out, files.json);
  await swap(options, [...files.uploads, out, ...options.attach]);
  summary(`**${options.tag}** serves ${version}: ${files.serves}`);
}
