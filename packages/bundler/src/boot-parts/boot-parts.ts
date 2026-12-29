import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin, ResolvedConfig, Rolldown } from 'vite';
import { inlineScript } from '../standalone/inline-script.ts';
import { bootSlices } from './boot-slices.ts';
import { callsOnLoad } from './calls-on-load.ts';
import { pageFiles } from './page-files.ts';
import { runOrder } from './run-order.ts';
import { type PageStart, steppedPage } from './stepped-page.ts';

export type { OpeningFiles } from './stepped-page.ts';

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
    importsOf: (id) => context.getModuleInfo(id)?.importedIds,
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
  return runOrder(entries, (name) => importsOf.get(name));
}

async function startOf(
  bundle: Rolldown.OutputBundle,
  { root, base }: ResolvedConfig,
  ahead: OpenAhead | undefined,
): Promise<PageStart> {
  const boot = chunksInOrder(bundle);
  const parts = boot.map((name) => base + name);
  if (!ahead) {
    return { parts };
  }
  const script = await inlineScript(resolve(root, ahead.script));
  const files = Object.entries(ahead.pages).map(([name, routes]) => {
    const modules = routes.map((route) => resolve(root, route));
    return [name, pageFiles(bundle, modules, { base, boot })];
  });
  return { parts, opening: { script, ahead: Object.fromEntries(files) } };
}

async function stepPages({ root, build }: ResolvedConfig, start: PageStart): Promise<void> {
  const dir = resolve(root, build.outDir);
  const files = await readdir(dir);
  const pages = files.filter((file) => file.endsWith('.html')).map((file) => join(dir, file));
  const stepped = await Promise.all(
    pages.map(async (page) => {
      const html = await readFile(page, 'utf8');
      const started = steppedPage(html, start);
      await writeFile(page, started);
      return started !== html;
    }),
  );
  if (!stepped.includes(true)) {
    throw new Error(`No page of ${dir} starts from ${start.parts.at(-1)}.`);
  }
}

export interface OpenAhead {
  /** The pages to load ahead, by the name the script finds their files under:
   *  for each, the modules of its routes from the outermost, from the client's
   *  root. */
  pages: Record<string, readonly string[]>;
  /** What runs before anything is drawn, from the client's root: a script that
   *  finds the files to ask for in `PAGE_FILES`, as {@link OpeningFiles}. */
  script: string;
}

export interface BootPartsOptions {
  ahead?: OpenAhead;
}

/**
 * Starts a single-page app a part at a time. Its script is cut into chunks that
 * run one after the other, each in a task of its own, so the page answers and
 * draws while the app starts, on a phone too. With `ahead`, a script inside the
 * page asks for what it needs, and can ask for some of the app's pages before the
 * app has loaded. Sorts before `finishBuild`, which compresses the pages this
 * writes.
 */
export function bootParts({ ahead }: BootPartsOptions = {}): Plugin {
  let places: ReadonlyMap<string, number> = new Map();
  let step: (() => Promise<void>) | undefined;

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
    async writeBundle(_options, bundle) {
      const { config } = this.environment;
      const start = await startOf(bundle, config, ahead);
      step = () => stepPages(config, start);
    },
    buildApp: {
      order: 'post',
      async handler() {
        await step?.();
      },
    },
  };
}
