import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin, ResolvedConfig, Rolldown } from 'vite';
import { bootSlices } from './boot-slices.ts';
import { callsOnLoad } from './calls-on-load.ts';
import { runOrder } from './run-order.ts';
import { steppedPage } from './stepped-page.ts';

const MOST_PARTS = 60;
const PART_COST = 1_200_000;
const CALL_COST = 2_000;

function costOf(context: Rolldown.PluginContext, id: string): number {
  const code = context.getModuleInfo(id)?.code ?? '';
  return code.length + CALL_COST * callsOnLoad(context.parse(code));
}

function placesOf(context: Rolldown.PluginContext): ReadonlyMap<string, number> {
  const entries = [...context.getModuleIds()].filter((id) => context.getModuleInfo(id)?.isEntry);
  const parts = bootSlices(entries, {
    importsOf: (id) => context.getModuleInfo(id)?.importedIds ?? [],
    costOf: (id) => costOf(context, id),
    size: PART_COST,
  });
  return new Map(parts.flatMap((held, part) => held.map((id) => [id, part])));
}

const groupsOf = (partOf: (id: string) => number | undefined): Rolldown.CodeSplittingGroup[] =>
  Array.from({ length: MOST_PARTS }, (_, part) => ({
    name: `boot-${part}`,
    tags: ['$initial'],
    priority: MOST_PARTS - part,
    test: (id) => partOf(id) === part,
  }));

function chunksInOrder(bundle: Rolldown.OutputBundle): string[] {
  const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
  const importsOf = new Map(chunks.map(({ fileName, imports }) => [fileName, imports]));
  const entries = chunks.filter(({ isEntry }) => isEntry).map(({ fileName }) => fileName);
  return runOrder(entries, (name) => importsOf.get(name) ?? []);
}

async function stepPages({ root, base, build }: ResolvedConfig, chunks: string[]): Promise<void> {
  const dir = resolve(root, build.outDir);
  const parts = chunks.map((name) => base + name);
  const files = await readdir(dir);
  const pages = files.filter((file) => file.endsWith('.html')).map((file) => join(dir, file));
  const stepped = await Promise.all(
    pages.map(async (page) => {
      const html = await readFile(page, 'utf8');
      const started = steppedPage(html, parts);
      await writeFile(page, started);
      return started !== html;
    }),
  );
  if (!stepped.includes(true)) {
    throw new Error(`No page of ${dir} starts from ${parts.at(-1)}.`);
  }
}

/**
 * Starts a single-page app a part at a time. Its script is cut into chunks that
 * run one after the other, each in a task of its own, so the page answers and
 * draws while the app starts, on a phone too. Sorts before `finishBuild`, which
 * compresses the pages this writes.
 */
export function bootParts(): Plugin {
  let places: ReadonlyMap<string, number> = new Map();
  let chunks: string[] = [];
  return {
    name: 'kroma:boot-parts',
    enforce: 'post',
    applyToEnvironment: ({ name }) => name === 'client',
    buildEnd() {
      places = placesOf(this);
    },
    outputOptions: (options) => ({
      ...options,
      codeSplitting: { groups: groupsOf((id) => places.get(id)) },
    }),
    writeBundle(_options, bundle) {
      chunks = chunksInOrder(bundle);
    },
    buildApp: {
      order: 'post',
      async handler({ environments: { client } }) {
        if (client) {
          await stepPages(client.config, chunks);
        }
      },
    },
  };
}
