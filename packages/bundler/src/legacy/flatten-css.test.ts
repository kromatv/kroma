import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flattenCustomProperties } from './flatten-css';

function sheet(css: string): string {
  const path = join(mkdtempSync(join(tmpdir(), 'kroma-deep-')), 'style.css');
  writeFileSync(path, css);
  return path;
}

describe('flattenCustomProperties', () => {
  it.each([
    ['resolves against the pinned theme', ':root,[data-theme=dark]{--bg:#000}.a{color:var(--bg)}'],
    [
      'unwraps a prefers-color-scheme block for the pinned theme',
      ':root{--bg:#000}@media (prefers-color-scheme:light){:root{--bg:#fff}}.a{color:var(--bg)}',
    ],
    [
      'keeps a descendant selector scoped to the pinned theme',
      ':root{--bg:#000}[data-theme=dark] .a{color:var(--bg)}',
    ],
  ])('%s', async (_name, css) => {
    const path = sheet(css);
    await flattenCustomProperties(path, 'dark');
    expect(readFileSync(path, 'utf8')).toBe('.a{color:#000}');
  });

  it('keeps what a prefers-color-scheme block draws for the pinned theme', async () => {
    const path = sheet(
      ':root{--bg:#fff}@media (prefers-color-scheme:dark){.a{color:var(--bg)}}@media (min-width:9px){.b{color:var(--bg)}}',
    );
    await flattenCustomProperties(path, 'dark');
    expect(readFileSync(path, 'utf8')).toBe('.a{color:#fff}@media (min-width:9px){.b{color:#fff}}');
  });

  it('drops the themes it is not shipping', async () => {
    const path = sheet(
      ':root,[data-theme=dark]{--bg:#000}[data-theme=light]{--bg:#fff}.a{color:var(--bg)}',
    );
    await flattenCustomProperties(path, 'dark');
    const css = readFileSync(path, 'utf8');
    expect(css).toContain('#000');
    expect(css).not.toContain('#fff');
  });

  it('resolves a property defined through another property', async () => {
    const path = sheet(':root{--ink:#0a0a0c;--text:var(--ink)}.a{color:var(--text)}');
    await flattenCustomProperties(path, 'dark');
    expect(readFileSync(path, 'utf8')).toBe('.a{color:#0a0a0c}');
  });

  it('draws a style that follows the breakpoints at the last step, as a television does', async () => {
    const path = sheet(
      '.a{height:var(--h,16px)}[data-kroma-bp~=md]{--h:28px}[data-kroma-bp~="tv"]{--h:40px}',
    );

    await flattenCustomProperties(path, 'dark');

    expect(readFileSync(path, 'utf8')).toBe('.a{height:40px}');
  });

  it.each([
    ['32px|8px', '[data-kroma-bp~=md]{--g:32px}'],
    ['24px|8px', ''],
    ['|8px', ':root{--g:;}'],
  ])('writes the gap %s into the marker that names it', async (gap, step) => {
    const path = sheet(`.a[data-kroma-gap-static="var(--g,24px)|var(--f,8px)"]{order:0}${step}`);

    await flattenCustomProperties(path, 'dark');

    expect(readFileSync(path, 'utf8')).toBe(`.a[data-kroma-gap-static="${gap}"]{order:0}`);
  });

  it.each([
    '.a{color:var(--never-defined)}',
    '.a[data-kroma-gap-static="var(--never-defined)|"]{order:0}',
  ])('throws rather than emit %s, which an engine below M49 would drop', async (css) => {
    const path = sheet(css);
    await expect(flattenCustomProperties(path, 'dark')).rejects.toThrow('--never-defined');
  });
});
