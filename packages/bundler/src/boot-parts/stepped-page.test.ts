import { describe, expect, it } from 'vitest';
import { steppedPage } from './stepped-page';

const FIRST = '/assets/boot-0-A1b2C3d4.js';
const ENTRY = '/assets/index-Z9y8X7w6.js';
const PARTS = [FIRST, ENTRY];
const SHEET = '<link rel="stylesheet" href="/assets/kit-Q1w2E3r4.css" data-precedence="default"/>';

const FONT =
  '<link rel="preload" href="/assets/hanken-N1m2B3v4.woff2" as="font" crossorigin="" type="font/woff2"/>';

const preload = (src: string, priority: string) =>
  `<link rel="modulepreload" href="${src}" fetchPriority="${priority}"/>`;

const page = (entry = ENTRY) =>
  [
    '<html><head>',
    '<meta charSet="utf-8"/>',
    FONT,
    SHEET,
    preload(FIRST, 'low'),
    preload(ENTRY, 'low'),
    preload('/assets/home-L0k9J8h7.js', 'low'),
    '</head><body><img alt="KROMA"/>',
    `<script type="module" async="" src="${entry}"></script>`,
    '</body></html>',
  ].join('');

describe('steppedPage', () => {
  it('runs the parts in order, with a task let through after each', () => {
    const stepped = steppedPage(page(), { parts: PARTS });

    expect(stepped).not.toContain(`src="${ENTRY}"`);
    expect(stepped).toContain(
      `for(const part of ["${FIRST}","${ENTRY}"]){await import(part);await next()}</script></body>`,
    );
  });

  it('asks for the font and the style sheet once the page is drawn, before its script', () => {
    const stepped = steppedPage(page(), { parts: PARTS });

    expect(stepped.split(SHEET)).toHaveLength(2);
    expect(stepped.split(FONT)).toHaveLength(2);
    expect(stepped).toContain(`<img alt="KROMA"/>${FONT}${SHEET}<script type="module">`);
  });

  it('preloads every part at high priority, and nothing else', () => {
    const stepped = steppedPage(page(), { parts: PARTS });

    expect(stepped).toContain(preload(FIRST, 'high'));
    expect(stepped).toContain(preload(ENTRY, 'high'));
    expect(stepped).toContain(preload('/assets/home-L0k9J8h7.js', 'low'));
  });

  it('starts a page that has no style sheet too', () => {
    const plain = page().replace(SHEET, '').replace(FONT, '');

    expect(steppedPage(plain, { parts: PARTS })).toContain(
      '<img alt="KROMA"/><script type="module">',
    );
  });

  it('leaves a page alone that starts from another script, or from none', () => {
    const other = page('/assets/other-M4n5B6v7.js');
    const still = '<html><body>404</body></html>';

    expect(steppedPage(other, { parts: PARTS })).toBe(other);
    expect(steppedPage(still, { parts: PARTS })).toBe(still);
  });

  describe('with an opening', () => {
    const ahead = { login: { scripts: ['/assets/login.js'], words: { fr: ['/assets/fr.js'] } } };
    const opened = (script = 'open(PAGE_FILES)', html = page()) =>
      steppedPage(html, { parts: PARTS, opening: { script, ahead } });

    it('hands its script every file, right after the encoding and the place a server fills, and preloads none itself', () => {
      const files = {
        boot: PARTS,
        later: ['/assets/home-L0k9J8h7.js'],
        sheet: '/assets/kit-Q1w2E3r4.css',
        ahead,
      };

      expect(opened()).toContain(
        `<head><meta charSet="utf-8"/><meta name="opening" content=""><script>{const PAGE_FILES=${JSON.stringify(files)};open(PAGE_FILES)}</script>`,
      );
      expect(opened()).not.toContain('modulepreload');
    });

    it('opens the head of a page that names no encoding', () => {
      const bare = page().replace('<meta charSet="utf-8"/>', '');

      expect(opened('open()', bare)).toContain(
        '<head><meta name="opening" content=""><script>{const PAGE_FILES=',
      );
    });

    it('hands its script no style sheet of a page that has none', () => {
      expect(opened('open()', page().replace(SHEET, ''))).toContain('"sheet":""');
    });

    it('writes a script as it is, whatever a replacement would read in it', () => {
      expect(opened("open('$&')")).toContain("open('$&')}</script>");
    });

    it('lets no file name close the script', () => {
      const html = page().replace('/assets/home-L0k9J8h7.js', '/assets/</script>.js');

      expect(opened('open()', html)).toContain(String.raw`"/assets/\u003c/script>.js"`);
    });
  });
});
