import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { reactCompiler } from '@kromatv/bundler/react-compiler';
import { webResolve } from '@kromatv/bundler/rnw';
import { CORE_LOCALES } from '@kromatv/core/vite';
import { localeNames, readLocale, readProject, scanCatalogs } from '@kromatv/i18n/vite';
import { kromaBoundStyles } from '@kromatv/ui/vite';
import * as Tabler from '@tabler/icons-react';
import { defineConfig } from 'vite';
import { namedGlyphs } from './plugin/named-glyphs.ts';
import { standIns } from './plugin/stand-ins.ts';
import { SHARED_MODULES } from './src/shared.ts';

const HOST = 'host:';

const from = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const domains = readdirSync(from('../client/src/api'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `@kromatv/client/${entry.name}`);

const shared = [
  ...SHARED_MODULES.filter((name) => !/^react(?:-dom)?(?:\/|$)/.test(name)),
  ...domains,
  '@kromatv/module-sdk/testing',
  '@kromatv/ui/testing',
];

const messages = () => {
  const { source } = readProject(CORE_LOCALES);
  const names = localeNames(CORE_LOCALES, scanCatalogs(CORE_LOCALES));
  return [
    `export const catalogs = ${JSON.stringify({ [source]: readLocale(CORE_LOCALES, source) })};`,
    `export const names = ${JSON.stringify(names)};`,
    'export const deferred = {};',
    'export const lazy = {};',
  ].join('\n');
};

export default defineConfig({
  plugins: [
    {
      name: 'kroma:host-entries',
      resolveId: (id) => (id.includes(HOST) ? `\0${HOST}${id.split(HOST)[1]}` : null),
      load: (id) =>
        id.startsWith(`\0${HOST}`)
          ? `export * from ${JSON.stringify(id.slice(HOST.length + 1))};`
          : null,
    },
    standIns({
      '/core/src/locales/catalogs.web.ts': messages,
      '/ui/src/lib/icons/glyph-source.ts': () => namedGlyphs(Object.keys(Tabler)),
      '/ui/src/lib/icons/flag-svg.web.ts': () =>
        'export const flagSvgNow = () => undefined;\nexport const fetchFlagSvg = async () => undefined;',
    }),
    kromaBoundStyles({ repoRoot: from('../..') }),
    reactCompiler(),
  ],
  resolve: webResolve({}),
  define: { global: 'globalThis', 'process.env.NODE_ENV': '"test"' },
  build: {
    target: 'es2022',
    minify: false,
    lib: {
      formats: ['es'],
      entry: {
        setup: from('../../vitest.setup.ts'),
        vitest: from('./src/vitest.ts'),
        ...Object.fromEntries(shared.map((name) => [name, HOST + name])),
      },
    },
    rolldownOptions: {
      platform: 'node',
      external: [
        /^node:/,
        /^react(?:-dom)?(?:\/|$)/,
        /^vitest(?:\/|$)/,
        '@testing-library/react',
        'vite',
      ],
      output: { entryFileNames: '[name].js', chunkFileNames: 'chunks/[name]-[hash].js' },
    },
  },
});
