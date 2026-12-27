import { join } from 'node:path';
import { TempRoot } from '../../temp-root.fixture';

const SHARED = ['react', '@kromatv/module-sdk', '@kromatv/ui/kit', '@kromatv/core'];

const PACKAGE = {
  name: '@kromatv/sdk',
  type: 'module',
  imports: { '#ui/*': { types: './types/ui/src/*.d.ts' } },
};

const PRESET = {
  compilerOptions: {
    module: 'ESNext',
    moduleResolution: 'bundler',
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    noUnusedLocals: true,
    types: [],
    paths: {
      '@kromatv/module-sdk': ['./types/module-sdk/src/index.d.ts'],
      '@kromatv/ui/kit': ['./types/ui/src/kit.d.ts'],
      '@kromatv/core': ['./types/core/src/index.d.ts'],
      '@kromatv/client/*': ['./types/client/src/api/*/index.d.ts'],
    },
  },
};

const shared = SHARED.map((specifier) => `'${specifier}'`).join(', ');

/** What each entry of a made-up SDK declares. */
export interface Declared {
  kit?: string;
  core?: string;
  sdk?: string;
  files?: Record<string, string>;
}

/** Unpacked SDKs side by side, each a few declarations long. */
export class UnpackedSdks extends TempRoot {
  unpack(name: string, { kit = '', core = '', sdk = '', files = {} }: Declared): string {
    const all: Record<string, string> = {
      'package.json': JSON.stringify(PACKAGE),
      'tsconfig.module.json': JSON.stringify(PRESET),
      'types/module-sdk/src/shared.d.ts': `export declare const SHARED_MODULES: readonly [${shared}];`,
      'types/module-sdk/src/index.d.ts': `${sdk}\nexport {};`,
      'types/ui/src/kit.d.ts': `${kit}\nexport {};`,
      'types/core/src/index.d.ts': `${core}\nexport {};`,
      'types/client/src/api/media/index.d.ts': 'export type ItemId = string;',
      ...files,
    };
    this.write(
      Object.fromEntries(Object.entries(all).map(([file, text]) => [join(name, file), text])),
    );
    return this.at(name);
  }
}
