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

  it('throws rather than emit a sheet an engine below M49 would drop', async () => {
    const path = sheet('.a{color:var(--never-defined)}');
    await expect(flattenCustomProperties(path, 'dark')).rejects.toThrow('--never-defined');
  });
});
