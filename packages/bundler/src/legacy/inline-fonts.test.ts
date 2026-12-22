import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dist } from './dist.fixture';
import { inlineFonts } from './inline-fonts';

const face = (url: string) => `@font-face{src:url(${url});font-display:optional}`;
const DATA = 'url(data:font/woff2;base64,Zm9udA==)';

describe('the fonts of a packaged app', () => {
  it('move into every stylesheet that names them, however it quotes the path', () => {
    const { dir, read } = dist({
      'assets/style.css': face('./sans-1.woff2'),
      'legacy/style.css': face('"../assets/sans-1.woff2"'),
      'assets/sans-1.woff2': 'font',
    });

    inlineFonts(dir);

    expect(read('assets/style.css')).toBe(`@font-face{src:${DATA};font-display:swap}`);
    expect(read('legacy/style.css')).toBe(`@font-face{src:${DATA};font-display:swap}`);
  });

  it('are deleted once nothing names them, and kept while something does', () => {
    const { dir } = dist({
      'style.css': `${face('./sans.woff2')}${face('./mono.woff2')}`,
      'index.js': 'load("mono.woff2")',
      'sans.woff2': 'font',
      'mono.woff2': 'font',
    });

    inlineFonts(dir);

    expect(existsSync(join(dir, 'sans.woff2'))).toBe(false);
    expect(existsSync(join(dir, 'mono.woff2'))).toBe(true);
  });

  it('are counted by the characters they added', () => {
    const sheet = face('./sans.woff2');
    const { dir, read } = dist({ 'style.css': sheet, 'sans.woff2': 'font' });

    const added = inlineFonts(dir);

    expect(added).toBe(read('style.css').length - sheet.length);
  });

  it('leave a stylesheet alone when the file it names is not there', () => {
    const { dir, read } = dist({ 'style.css': face('./gone.woff2') });

    const added = inlineFonts(dir);

    expect(added).toBe(0);
    expect(read('style.css')).toBe(face('./gone.woff2'));
  });
});

it('drops the font preloads from the document, and nothing else', () => {
  const { dir, read } = dist({
    'index.html': [
      '<head>',
      '  <link rel="preload" as="font" href="./sans.woff2" crossorigin>',
      '  <link rel="stylesheet" href="./style.css">',
      '  <meta content="as="font"">',
      '</head>',
    ].join('\n'),
  });

  inlineFonts(dir);

  expect(read('index.html')).toBe(
    [
      '<head>',
      '  <link rel="stylesheet" href="./style.css">',
      '  <meta content="as="font"">',
      '</head>',
    ].join('\n'),
  );
});
