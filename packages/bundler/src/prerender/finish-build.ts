import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { raiseEntryPreload } from './entry-preload.ts';
import { type Precompressed, precompress } from './precompress.ts';

export interface FinishBuildOptions {
  /** Write a `.br` and a `.gz` beside the client's built assets. */
  precompress: boolean;
}

async function filesUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

async function raisePage(file: string): Promise<void> {
  const html = await readFile(file, 'utf8');
  const raised = raiseEntryPreload(html);
  if (raised !== html) {
    await writeFile(file, raised);
  }
}

const isPage = (file: string) => file.endsWith('.html');

/** The compression of a client's assets, begun as soon as they are written and
 *  finished once the pages are. */
class Compression {
  private readonly begun = new Set<string>();

  private readonly under: Promise<Precompressed>[] = [];

  begin(files: readonly string[]): void {
    const fresh = files.filter((file) => !this.begun.has(file));
    fresh.forEach((file) => this.begun.add(file));
    this.under.push(precompress(fresh));
  }

  async finish(): Promise<Precompressed> {
    const parts = await Promise.all(this.under);
    return {
      assets: parts.reduce((sum, { assets }) => sum + assets, 0),
      saved: parts.reduce((sum, { saved }) => sum + saved, 0),
    };
  }
}

const summary = ({ assets, saved }: Precompressed) =>
  `precompress: ${assets} assets, ${(saved / 1024).toFixed(0)} KiB saved`;

async function finishClient(
  { root, build, logger }: ResolvedConfig,
  compression: Compression | null,
): Promise<void> {
  const files = await filesUnder(resolve(root, build.outDir));
  await Promise.all(files.filter(isPage).map(raisePage));
  if (compression) {
    compression.begin(files);
    logger.info(summary(await compression.finish()));
  }
}

/**
 * The build's last steps, once the prerender has written the pages: every
 * page preloads its entry script at high priority, and with `precompress` every
 * compressible client asset gets its `.br` and `.gz`, which starts while the
 * server is still being built. Sorts before `exitAfterBuild`, which ends the
 * process.
 */
export function finishBuild(options: FinishBuildOptions): Plugin {
  const compression = options.precompress ? new Compression() : null;
  return {
    name: 'kroma:finish-build',
    enforce: 'post',
    writeBundle({ dir }, bundle) {
      if (dir && this.environment.name === 'client') {
        const written = Object.keys(bundle).map((name) => resolve(dir, name));
        compression?.begin(written.filter((file) => !isPage(file)));
      }
    },
    buildApp: {
      order: 'post',
      async handler(builder) {
        const config = builder.environments.client?.config;
        if (config) {
          await finishClient(config, compression);
        }
      },
    },
  };
}
