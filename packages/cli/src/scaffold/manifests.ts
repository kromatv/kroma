import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import { MODULE_SCHEMA_VERSION } from '@kromatv/registry';
import { type Answers, slugOf } from './plan';
import { sdkSpec, serverRange, type Versions } from './versions';

export type Json = Record<string, unknown>;

export const REACT = '^19.3.0';
const ZOD = '^4.6.7';
/** What a page is tested with. */
export const TESTS = {
  '@testing-library/react': '^16.3.3',
  jsdom: '^30.1.3',
  'react-dom': REACT,
  vitest: '^5.1.2',
};
/** What a page is typed with. */
export const TYPES = { '@types/react': '^19.3.0', typescript: '^7.1.2' };

/** The manifest, built as data rather than rendered, so it is valid JSON by
 *  construction and carries only the keys the answers call for. */
export function manifestFor(a: Answers, v: Versions): Json {
  const manifest: Json = {
    $schema: `https://modules.kroma.tv/schemas/${MODULE_SCHEMA_VERSION}/manifest.json`,
    schemaVersion: MODULE_SCHEMA_VERSION,
    id: a.id,
    name: a.name,
    version: '0.1.0',
    description: a.description,
    engines: { server: serverRange(v.server) },
  };
  if (a.kind !== 'server') {
    manifest.feRemote = { module: './remoteEntry.js' };
  }
  if (a.storage) {
    manifest.storage = {};
  }
  return manifest;
}

/** The module's `package.json`: the SDK, whose package also carries the CLI and
 *  the Rust crates, and what a page is typed and tested with. In a repository
 *  that gives all of it, only a page needs one, for what it imports besides. */
export function packageJsonFor(a: Answers, v: Versions): Json | null {
  if (a.home === 'own') {
    return standalonePackage(a, sdkSpec(v));
  }
  if (a.kind === 'server') {
    return null;
  }
  return a.home === 'kroma' ? repoPackage(a) : sharedPackage(a);
}

function sharedPackage({ id, description }: Answers): Json {
  return {
    name: id,
    version: '0.0.0',
    private: true,
    type: 'module',
    description,
    dependencies: { zod: ZOD },
  };
}

function repoPackage(a: Answers): Json {
  return {
    name: `@kromatv/module-${slugOf(a.id)}`,
    version: '0.0.0',
    private: true,
    type: 'module',
    description: a.description,
    exports: { '.': './ui/src/module.tsx' },
    scripts: { typecheck: 'bun check' },
    dependencies: { '@kromatv/module-sdk': 'workspace:*', '@kromatv/ui': 'workspace:*', zod: ZOD },
    peerDependencies: { react: REACT },
    devDependencies: TYPES,
  };
}

function standalonePackage(a: Answers, sdk: string): Json {
  const page = a.kind !== 'server';
  return {
    name: a.id,
    version: '0.0.0',
    private: true,
    type: 'module',
    description: a.description,
    scripts: {
      dev: 'kroma dev',
      test: 'kroma test',
      check: 'kroma check',
      build: 'kroma build',
      ...(page ? { typecheck: 'tsc --noEmit' } : {}),
    },
    dependencies: { [PUBLIC_NAME]: sdk, ...(page ? { zod: ZOD } : {}) },
    ...(page
      ? {
          peerDependencies: { react: REACT },
          devDependencies: { react: REACT, ...TESTS, ...TYPES },
        }
      : {}),
  };
}

/** The page's `tsconfig.json`, `depth` folders below the repository's root when
 *  it lives in KROMA's; `null` for a module with no page. */
export function tsconfigFor(a: Answers, depth: number): Json | null {
  if (a.kind === 'server') {
    return null;
  }
  if (a.home !== 'kroma') {
    return { extends: `${PUBLIC_NAME}/tsconfig`, include: ['ui/src'] };
  }
  const root = '../'.repeat(depth);
  return {
    extends: `${root}tsconfig.base.json`,
    compilerOptions: { noEmit: true, types: ['react'] },
    include: ['ui/src', `${root}packages/client/src/api/*/client.ts`],
  };
}
