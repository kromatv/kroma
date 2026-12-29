import type { Rolldown } from 'vite';
import { expect, it } from 'vitest';
import { pageFiles } from './page-files';

const LOGIN = '/client/src/routes/login.tsx';

interface Built {
  from?: string;
  imports?: string[];
  later?: string[];
}

function bundleOf(chunks: Record<string, Built>): Rolldown.OutputBundle {
  const files = Object.entries(chunks).map(
    ([fileName, { from = null, imports = [], later = [] }]) => [
      fileName,
      { type: 'chunk', fileName, facadeModuleId: from, imports, dynamicImports: later },
    ],
  );
  return Object.fromEntries([...files, ['kit.css', { type: 'asset', fileName: 'kit.css' }]]);
}

const BUNDLE = bundleOf({
  'index.js': { imports: ['kit.js'], later: ['login.js', 'home.js', 'app-fr.js', 'app-en.js'] },
  'kit.js': {},
  'login.js': { from: `${LOGIN}?tsr-split=component`, imports: ['kit.js', 'form.js'] },
  'form.js': { imports: ['field.js'], later: ['login-fr.js'] },
  'field.js': { later: ['hint.js'] },
  'hint.js': {},
  'home.js': { from: '/client/src/routes/index.tsx?tsr-split=component', later: ['home-fr.js'] },
  'app-fr.js': { from: '/core/src/locales/fr/app.json' },
  'app-en.js': { from: '/core/src/locales/en/app.json' },
  'login-fr.js': { from: '/core/src/locales/fr/admin/login.json' },
  'home-fr.js': { from: '/core/src/locales/fr/home.json' },
});

it('names the code of a page, what it imports first, without what every page starts from', () => {
  const { scripts } = pageFiles(BUNDLE, [LOGIN], { base: '/', boot: ['kit.js', 'index.js'] });

  expect(scripts).toEqual(['/field.js', '/form.js', '/login.js']);
});

it('names the messages of that code and of the client, by language', () => {
  const { words } = pageFiles(BUNDLE, [LOGIN], { base: '/tv/', boot: ['kit.js', 'index.js'] });

  expect(words).toEqual({ fr: ['/tv/app-fr.js', '/tv/login-fr.js'], en: ['/tv/app-en.js'] });
});

it('names the code and the messages of every route a page is made of', () => {
  const home = '/client/src/routes/index.tsx';

  const files = pageFiles(BUNDLE, [LOGIN, home], { base: '/', boot: ['kit.js', 'index.js'] });

  expect(files).toEqual({
    scripts: ['/field.js', '/form.js', '/login.js', '/home.js'],
    words: { fr: ['/app-fr.js', '/login-fr.js', '/home-fr.js'], en: ['/app-en.js'] },
  });
});

it('names nothing for a page the client has not got', () => {
  const page = pageFiles(bundleOf({ 'index.js': {} }), [LOGIN], { base: '/', boot: ['index.js'] });

  expect(page).toEqual({ scripts: [], words: {} });
});
