import { describe, expect, it } from 'vitest';
import { steppedPage } from './stepped-page';

const FIRST = '/assets/boot-0-A1b2C3d4.js';
const ENTRY = '/assets/index-Z9y8X7w6.js';
const PARTS = [FIRST, ENTRY];
const SHEET = '<link rel="stylesheet" href="/assets/kit-Q1w2E3r4.css" data-precedence="default"/>';

const preload = (src: string, priority: string) =>
  `<link rel="modulepreload" href="${src}" fetchPriority="${priority}"/>`;

const page = (entry = ENTRY) =>
  [
    '<html><head>',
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
    const stepped = steppedPage(page(), PARTS);

    expect(stepped).not.toContain(`src="${ENTRY}"`);
    expect(stepped).toContain(
      `for(const part of ["${FIRST}","${ENTRY}"]){await import(part);await next()}</script></body>`,
    );
  });

  it('asks for the style sheet once the page is drawn, before the script that waits for it', () => {
    const stepped = steppedPage(page(), PARTS);

    expect(stepped.split(SHEET)).toHaveLength(2);
    expect(stepped).toContain(`<img alt="KROMA"/>${SHEET}<script type="module">`);
  });

  it('preloads every part at high priority, and nothing else', () => {
    const stepped = steppedPage(page(), PARTS);

    expect(stepped).toContain(preload(FIRST, 'high'));
    expect(stepped).toContain(preload(ENTRY, 'high'));
    expect(stepped).toContain(preload('/assets/home-L0k9J8h7.js', 'low'));
  });

  it('starts a page that has no style sheet too', () => {
    const plain = page().replace(SHEET, '');

    expect(steppedPage(plain, PARTS)).toContain('<img alt="KROMA"/><script type="module">');
  });

  it('leaves a page alone that starts from another script, or from none', () => {
    const other = page('/assets/other-M4n5B6v7.js');
    const still = '<html><body>404</body></html>';

    expect(steppedPage(other, PARTS)).toBe(other);
    expect(steppedPage(still, PARTS)).toBe(still);
  });
});
