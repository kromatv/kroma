import type { Plugin, Rolldown } from 'vite';

const LISTED = 10;

const PACKAGE = /^(?:@[^/]+\/)?[^/]+/;

const WORKSPACE = /\/((?:packages|modules)\/[^/]+)\//;

interface BootScriptOptions {
  /** The most kilobytes of minified script the entry may hold, with everything
   *  it imports before it runs. */
  kilobytes: number;
}

const kilobytesOf = (bytes: number) => bytes / 1000;

function bootChunks(bundle: Rolldown.OutputBundle): Rolldown.OutputChunk[] {
  const chunkOf = (name: string) => {
    const file = bundle[name];
    return file?.type === 'chunk' ? [file] : [];
  };
  const loaded = new Set(
    Object.keys(bundle)
      .flatMap(chunkOf)
      .filter((chunk) => chunk.isEntry),
  );
  for (const chunk of loaded) {
    chunk.imports.flatMap(chunkOf).forEach((imported) => loaded.add(imported));
  }
  return [...loaded];
}

function ownerOf(id: string): string {
  const [, ...installed] = id.split('/node_modules/');
  return (
    PACKAGE.exec(installed.at(-1) ?? '')?.[0] ?? WORKSPACE.exec(id)?.[1] ?? 'the client itself'
  );
}

function heaviest(chunks: readonly Rolldown.OutputChunk[]): string[] {
  const weights = new Map<string, number>();
  for (const [id, { renderedLength }] of chunks.flatMap((chunk) => Object.entries(chunk.modules))) {
    const owner = ownerOf(id);
    weights.set(owner, (weights.get(owner) ?? 0) + renderedLength);
  }
  return [...weights]
    .sort(([, a], [, b]) => b - a)
    .slice(0, LISTED)
    .map(([owner, bytes]) => `${kilobytesOf(bytes).toFixed(0).padStart(7)} kB  ${owner}`);
}

function overLimit(chunks: readonly Rolldown.OutputChunk[], limit: number): string | null {
  const bytes = chunks.reduce((sum, { code }) => sum + Buffer.byteLength(code), 0);
  if (kilobytesOf(bytes) <= limit) {
    return null;
  }
  return [
    `The client loads ${kilobytesOf(bytes).toFixed(0)} kB of script before its first screen, over the ${limit} kB that \`bootScript\` allows.`,
    'What it holds, heaviest first, as written before it is minified:',
    ...heaviest(chunks),
    'Reach what the first screen does not draw through `import()`. A namespace `import()` of a package the client also imports keeps all of it here: give it a file of its own that re-exports the package.',
  ].join('\n');
}

/** Fails a client build whose first screen waits for more script than `kilobytes`,
 *  and names the packages that weigh the most in it. */
export function bootScript({ kilobytes }: BootScriptOptions): Plugin {
  return {
    name: 'kroma:boot-script',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const over =
          this.environment.name === 'client' ? overLimit(bootChunks(bundle), kilobytes) : null;
        if (over) {
          this.error(over);
        }
      },
    },
  };
}
