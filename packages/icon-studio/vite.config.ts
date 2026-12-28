import { kroma } from '@kromatv/bundler';
import { thirdPartyNotices } from '@kromatv/bundler/third-party-notices';
import { defineConfig, type Plugin } from 'vite';
import { tablerFromPackage, tablerOutlines } from './src/library/tabler-files.ts';

function tablerIcons(): Plugin {
  return {
    name: 'kroma:tabler-icons',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'tabler.json',
        originalFileName: tablerOutlines(),
        source: JSON.stringify(tablerFromPackage()),
      });
    },
  };
}

/** The page is in English alone, so the other languages stay out of the SDK. */
function inEnglish(): Plugin {
  return {
    name: 'kroma:in-english',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      return id.endsWith('/locales/catalog-files.ts') ? code.replace('./*/', './en/') : undefined;
    },
  };
}

export default defineConfig({
  plugins: [
    inEnglish(),
    kroma(),
    tablerIcons(),
    thirdPartyNotices({ title: 'KROMA icon studio: third-party notices' }),
  ],
  build: { outDir: 'dist', cssCodeSplit: false },
});
