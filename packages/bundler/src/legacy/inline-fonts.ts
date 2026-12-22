import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const WOFF2_URL = /url\((["']?)([^)"']*\.woff2)\1\)/g;
const OPTIONAL_DISPLAY = /font-display\s*:\s*optional/g;

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name));
}

function rewritten(path: string, next: (text: string) => string): number {
  const before = readFileSync(path, 'utf8');
  const after = next(before);
  if (after !== before) {
    writeFileSync(path, after);
  }
  return after.length - before.length;
}

/** `css` with every font found beside it as a `data:` URI, each one handed to
 *  `onInlined`, and unchanged when it names none. */
function withFonts(css: string, dir: string, onInlined: (font: string) => void): string {
  const inlined = css.replace(WOFF2_URL, (whole, _quote, ref: string) => {
    const font = join(dir, ref);
    if (!existsSync(font)) {
      return whole;
    }
    onInlined(font);
    return `url(data:font/woff2;base64,${readFileSync(font).toString('base64')})`;
  });
  return inlined === css ? css : inlined.replace(OPTIONAL_DISPLAY, 'font-display:swap');
}

function isFontPreload(line: string): boolean {
  const tag = line.trimStart();
  return tag.startsWith('<link ') && tag.includes('as="font"');
}

// By line rather than by pattern: vite emits each preload on its own, and any
// regex for a tag is a star before a literal, which backtracks across the
// document on every near miss.
function withoutFontPreloads(html: string): string {
  return html
    .split('\n')
    .filter((line) => !isFontPreload(line))
    .join('\n');
}

function dropUnnamed(distDir: string, fonts: Iterable<string>): void {
  const texts = filesUnder(distDir).filter((path) => !path.endsWith('.woff2'));
  for (const font of fonts) {
    if (!texts.some((path) => readFileSync(path).includes(basename(font)))) {
      rmSync(font);
    }
  }
}

/**
 * Moves the fonts of a packaged app into its stylesheets, and answers how many
 * characters that added. A packaged TV app is opened from a local path, where
 * an engine fetches a font in CORS mode and the request fails in every tier.
 *
 * `optional` becomes `swap` with it: the kit's `font-display: optional` is only
 * right under a preload, which a packaged origin cannot satisfy, and would drop
 * a late face for the life of the page. The preload links go too, since the CSS
 * now carries the bytes they point at, and so does each font no file names.
 */
export function inlineFonts(distDir: string): number {
  const inlined = new Set<string>();
  const added = filesUnder(distDir)
    .filter((path) => path.endsWith('.css'))
    .map((sheet) =>
      rewritten(sheet, (css) => withFonts(css, dirname(sheet), (font) => inlined.add(font))),
    )
    .reduce((total, one) => total + one, 0);
  const index = join(distDir, 'index.html');
  if (existsSync(index)) {
    rewritten(index, withoutFontPreloads);
  }
  dropUnnamed(distDir, inlined);
  return added;
}
