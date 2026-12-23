import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';

const UNPUBLISHED = [
  'src/**/*.test.*',
  'src/**/*.story.*',
  'src/**/*.demo.*',
  'src/**/*.fixtures.*',
  'src/**/*.fixture.*',
  'src/**/*.docs.mdx',
  'src/workbench-config.tsx',
  'src/testing.tsx',
];

const stageConfig = (outDir: string) => ({
  extends: './tsconfig.json',
  compilerOptions: {
    noEmit: false,
    declaration: true,
    emitDeclarationOnly: true,
    incremental: false,
    rootDir: '.',
    outDir,
  },
  include: ['src'],
  exclude: UNPUBLISHED,
});

/** One package's declarations, emitted from a tsconfig beside its own (type
 *  roots resolve from there) that keeps `src` minus tests, stories and demos.
 *  The root stays the package, so a source that reaches a sibling tree
 *  (`vite/`) still emits. */
export async function emitDeclarations(from: string, outDir: string): Promise<void> {
  const config = join(from, 'tsconfig.stage.json');
  writeFileSync(config, JSON.stringify(stageConfig(outDir)));
  const result = await $`bun x tsc --project ${config}`.cwd(from).nothrow();
  rmSync(config);
  if (result.exitCode !== 0) {
    throw new Error(
      `${from}: declaration emit failed:\n${result.stdout.toString()}${result.stderr.toString()}`,
    );
  }
}
