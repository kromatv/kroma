import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { reactCompiler } from '@kromatv/bundler/react-compiler';
import { webResolve } from '@kromatv/bundler/rnw';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { iconSubset } from './scripts/icon-subset.ts';
import { PUBLISHED_TWINS } from './scripts/published-twins.ts';
import { kromaBoundStyles } from './vite/bind/index.ts';

const src = (p: string) => fileURLToPath(new URL(`./src/${p}`, import.meta.url));

const NATIVE = process.env.KROMA_UI_TARGET === 'native';
const NO_LOCALE_NAMES = '\0kroma-ui-no-locale-names';
const NO_CATALOG_FILES = '\0kroma-ui-no-catalog-files';
const FLAG_DIR = '/node_modules/country-flag-icons/';
const FLAG_MODULE = /\/string\/1x1\/([A-Z]{2})\.js$/;
const NO_FLAG = '\0kroma-ui-no-flag';

// Metro's precedence in reverse of the web's: a plain file wins, and `.native.*`
// wins over it. `.web.*` is never seen.
const nativeResolve = {
  alias: [{ find: /^#ui\//, replacement: `${fileURLToPath(new URL('./src', import.meta.url))}/` }],
  extensions: ['.native.tsx', '.native.ts', '.tsx', '.ts', '.jsx', '.js', '.json', '.mjs'],
};

// A native host brings its own React Native, its own SVG renderer, its own
// masked view and its own Expo media; the web build folds the first into
// react-native-web and never reaches the others.
const NATIVE_EXTERNAL = [
  /^react-native$/,
  /^react-native\//,
  'react-native-svg',
  '@react-native-masked-view/masked-view',
  'expo-image',
  'expo-video',
  /^@tabler\/icons-react-native(?:\/|$)/,
];

export default defineConfig({
  plugins: [
    // The brand intro's two films are 11.5 MB of KROMA, and the component
    // hands off at once when it has no film to play. `new URL(asset,
    // import.meta.url)` is read by Vite's asset plugin rather than through
    // `resolve.alias`, so it is intercepted here.
    {
      name: 'kroma-ui-drop-brand-media',
      enforce: 'pre' as const,
      transform(code: string, id: string) {
        if (!id.endsWith('kroma-intro/constants.ts')) {
          return null;
        }
        return code.replace(/new URL\([^)]*kroma-intro[^)]*\)\.href/g, "''");
      },
    },
    {
      // The published kit speaks a host's catalogs, not KROMA's.
      name: 'kroma-ui-inject-i18n',
      enforce: 'pre' as const,
      resolveId(id: string) {
        if (id === 'virtual:kroma-catalog-files') {
          return NO_CATALOG_FILES;
        }
        return id === 'virtual:kroma-locale-names' ? NO_LOCALE_NAMES : null;
      },
      load(id: string) {
        if (id === NO_LOCALE_NAMES) {
          return 'export default undefined;';
        }
        if (id === NO_CATALOG_FILES) {
          return 'export default [];';
        }
        for (const swap of PUBLISHED_TWINS) {
          if (id.endsWith(`${swap}.ts`)) {
            return readFileSync(src(`${swap}.published.ts`), 'utf8');
          }
        }
        return null;
      },
    },
    {
      name: 'kroma-ui-external-flags',
      enforce: 'pre' as const,
      resolveId(id: string) {
        if (!id.includes(FLAG_DIR)) {
          return null;
        }
        const flag = FLAG_MODULE.exec(id)?.[1];
        return flag === undefined
          ? NO_FLAG
          : { id: `country-flag-icons/string/1x1/${flag}`, external: true };
      },
      load(id: string) {
        return id === NO_FLAG ? 'export default undefined;' : null;
      },
    },
    {
      name: 'kroma-ui-icon-subset',
      enforce: 'pre' as const,
      load(id: string) {
        if (NATIVE || !id.endsWith('lib/icons/glyph-source.ts')) {
          return null;
        }
        return iconSubset(fileURLToPath(new URL('.', import.meta.url)));
      },
    },
    kromaBoundStyles({ repoRoot: fileURLToPath(new URL('../..', import.meta.url)) }),
    reactCompiler(),
    react(),
  ],
  resolve: NATIVE ? nativeResolve : webResolve(),
  define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: NATIVE ? 'dist/native' : 'dist',
    assetsInlineLimit: 0,
    emptyOutDir: !NATIVE,
    minify: false,
    sourcemap: true,
    lib: {
      entry: {
        kit: src('kit.ts'),
        tokens: src('core/tokens/index.ts'),
        atomic: src('core/atomic/index.ts'),
        intl: src('lib/language/intl.ts'),
        'device-store': src('lib/device/device-store.ts'),
        'remote-keys': src('lib/keys/remote-keys.ts'),
        testing: src('testing.tsx'),
        'i18n-host': src('i18n-host.ts'),
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'react/compiler-runtime',
        'react-dom/client',
        /^zod(?:\/|$)/,
        /^@lezer\//,
        /^country-flag-icons(?:\/|$)/,
        '@testing-library/react',
        ...(NATIVE ? NATIVE_EXTERNAL : ['react-native-web', /^@tabler\/icons-react(?:\/|$)/]),
      ],
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
