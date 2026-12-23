import { describe, expect, it } from 'vitest';
import { dist } from './dist.fixture';
import { type LegacyFinalizeOptions, legacyFinalize, pinnedTheme } from './legacy-finalize';

const DOCUMENT = `<html data-theme="light">
  <head>
    <script type="module" crossorigin src="./assets/index-1.js"></script>
    <link rel="stylesheet" crossorigin href="./assets/style-1.css">
  </head>
  <body></body>
</html>`;

const FACE = '@font-face{font-family:Sans;src:url(./sans.woff2);font-display:optional}';
const THEMES =
  '[data-theme="light"]{--ink:#111}[data-theme="dark"]{--ink:#eee}.a{color:var(--ink)}';

function built(tier: string) {
  return dist({
    'index.html': DOCUMENT,
    'assets/index-1.js': 'boot()',
    'assets/style-1.css': FACE,
    'assets/sans.woff2': 'font'.repeat(200),
    'assets/logo.png': 'x'.repeat(8192),
    [`${tier}/assets/logo.png`]: 'x'.repeat(8192),
    [`${tier}/index.js`]: `const show = () => logo("./${tier}/assets/logo.png"); show();`,
    [`${tier}/style.css`]: THEMES,
  });
}

async function finalize(options: LegacyFinalizeOptions): Promise<string[]> {
  const said: string[] = [];
  const { closeBundle } = legacyFinalize(options);
  if (typeof closeBundle !== 'function') {
    throw new Error('the finalizer lost its hook');
  }
  await Reflect.apply(closeBundle, { info: (line: string) => said.push(line) }, []);
  return said;
}

describe('a tier that keeps custom properties', () => {
  it('is lowered on its own when another tier writes the gate', async () => {
    const { dir, read } = built('legacy');

    const said = await finalize({ distDir: dir, chrome: 53 });

    expect(read('legacy/style.css')).toContain('var(--ink)');
    expect(read('legacy/index.js')).toContain('./assets/logo.png');
    expect(read('index.html')).toBe(DOCUMENT);
    expect(said).toEqual(['[legacy] deduped 0.01 MB shared with the modern tier']);
  });

  it('writes the gate, fonts inlined, when it is the last one built', async () => {
    const { dir, read } = built('legacy');

    const said = await finalize({ distDir: dir, chrome: 53, gate: [{ dir: 'legacy' }] });

    expect(read('index.html')).toContain("src = './legacy/index.js';");
    expect(read('assets/style-1.css')).toContain('font-display:swap');
    expect(said[0]).toBe('[legacy] inlined 1 kB of fonts into the CSS');
  });
});

describe('a tier below custom properties', () => {
  it('has them resolved for the theme of the document, and its syntax lowered', async () => {
    const { dir, read } = built('deep');

    const said = await finalize({ distDir: dir, chrome: 47, dir: 'deep', deep: true });

    expect(read('deep/style.css')).toContain('color:#111');
    expect(read('deep/style.css')).not.toContain('var(');
    expect(read('deep/index.js')).not.toMatch(/\bconst\b/);
    expect(said[0]).toBe('[deep] lowered to chromium 47, theme pinned to light');
  });
});

it('says nothing where there is nothing to inline or to share', async () => {
  const { dir } = dist({
    'index.html': DOCUMENT,
    'legacy/index.js': 'boot()',
    'legacy/style.css': '.a{color:red}',
  });

  const said = await finalize({ distDir: dir, chrome: 53, gate: [{ dir: 'legacy' }] });

  expect(said).toEqual([]);
});

it('pins the dark theme on a document that names none', () => {
  expect(pinnedTheme('<html lang="en">')).toBe('dark');
});
