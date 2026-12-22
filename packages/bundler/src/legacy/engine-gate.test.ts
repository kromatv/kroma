// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { type GateTier, gatedDocument } from './engine-gate';

const MODERN = `<!doctype html>
<html data-theme="dark">
  <head>
    <script type="module" crossorigin src="./assets/index-1.js"></script>
    <link rel="modulepreload" crossorigin href="./assets/vendor-2.js">
    <link rel="modulepreload" crossorigin href="./assets/react-3.js">
    <link rel="stylesheet" crossorigin href="./assets/style-4.css">
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;

const TIERS: GateTier[] = [{ dir: 'legacy', probe: 'window.hasVariables' }, { dir: 'deep' }];

const parsed = (html: string) => new DOMParser().parseFromString(html, 'text/html');

function execute(code: string): void {
  const script = document.createElement('script');
  script.textContent = code;
  document.body.append(script);
  script.remove();
}

function loaded() {
  const links = [...document.querySelectorAll('link')];
  const [bundle] = document.querySelectorAll('script');
  return {
    asked: links.map((link) => [link.rel, link.getAttribute('href')]),
    src: bundle?.getAttribute('src'),
    type: bundle?.type,
  };
}

interface Features {
  layers?: boolean;
  variables?: boolean;
}

function boot({ layers = false, variables = false }: Features = {}) {
  execute(`window.CSSLayerBlockRule = ${layers ? '{}' : 'undefined'}`);
  execute(`window.hasVariables = ${variables}`);
  execute(parsed(gatedDocument(MODERN, TIERS)).querySelector('script')?.text ?? '');
  return loaded();
}

afterEach(() => {
  for (const node of document.querySelectorAll('link, script')) {
    node.remove();
  }
});

describe('the bundle an engine loads', () => {
  it('is the modern one, preloads first, where cascade layers exist', () => {
    expect(boot({ layers: true, variables: true })).toEqual({
      asked: [
        ['stylesheet', './assets/style-4.css'],
        ['modulepreload', './assets/vendor-2.js'],
        ['modulepreload', './assets/react-3.js'],
      ],
      src: './assets/index-1.js',
      type: 'module',
    });
  });

  it('is the first older tier whose probe holds', () => {
    expect(boot({ variables: true })).toEqual({
      asked: [['stylesheet', './legacy/style.css']],
      src: './legacy/index.js',
      type: '',
    });
  });

  it('is the last tier where no probe holds', () => {
    expect(boot()).toMatchObject({ src: './deep/index.js' });
  });
});

describe('the document an old engine parses', () => {
  const gated = gatedDocument(MODERN, [{ dir: 'legacy' }]);

  it('names no modern asset outside the gate', () => {
    const page = parsed(gated);
    page.querySelector('script')?.remove();

    const outside = page.documentElement.outerHTML;

    expect(outside).not.toContain('./assets/');
    expect(outside).not.toContain('crossorigin');
    expect(outside).toContain('<div id="root"></div>');
  });

  it('ends its body with the gate', () => {
    expect(gated).toMatch(/<\/script>\n {2}<\/body>/);
  });

  it('falls back to its one older tier without a probe', () => {
    expect(gated).toContain("        else {\n          css = './legacy/style.css';");
  });
});

it.each([
  ['bundle', MODERN.replace('type="module"', '')],
  ['stylesheet', MODERN.replace('rel="stylesheet"', '')],
])('refuses a document with no modern %s to gate', (_missing, html) => {
  expect(() => gatedDocument(html, TIERS)).toThrow('not found in dist/index.html');
});
