import { raisePreloads } from '../prerender/entry-preload.ts';
import type { PageFiles } from './page-files.ts';

const ENTRY = /<script type="module" async="" src="([^"]+)"><\/script>/;
const STYLES = /<link rel="stylesheet"[^>]*>/g;
const SHEETS = /<link rel="stylesheet"[^>]* href="([^"]+)"/g;
const FONTS = /<link rel="preload"[^>]* as="font"[^>]*>/g;
const SCRIPTS = /<link rel="modulepreload"[^>]* href="([^"]+)"[^>]*>/g;
const HEAD = /<head>(?:<meta charset=[^>]*>)?/i;

const LEFT_TO_FILL = '<meta name="opening" content="">';

const NEXT_TASK =
  'globalThis.scheduler?.yield?()=>scheduler.yield():()=>new Promise((done)=>setTimeout(done))';

const stepThrough = (parts: readonly string[]) =>
  `<script type="module">const next=${NEXT_TASK};for(const part of ${JSON.stringify(parts)}){await import(part);await next()}</script>`;

/** The files a page can ask for, which the script it opens with finds in
 *  `PAGE_FILES`: a page that has one preloads no script by itself. */
export interface OpeningFiles<Page extends string = string> {
  /** What the client starts from, in the order it runs. */
  boot: readonly string[];
  /** What the page as it was built preloads beside that. */
  later: readonly string[];
  /** The style sheet the page is drawn with. */
  sheet: string;
  /** What each page opened ahead loads. */
  ahead: Record<Page, PageFiles>;
}

interface Opening {
  /** The script to run before anything is drawn. */
  script: string;
  ahead: OpeningFiles['ahead'];
}

export interface PageStart {
  /** The addresses of the parts in the order they run, the entry last. */
  parts: readonly string[];
  opening?: Opening;
}

const hrefsOf = (html: string, links: RegExp) =>
  Array.from(html.matchAll(links), ([, href]) => String(href));

function openedBy(html: string, { script, ahead }: Opening, boot: readonly string[]): string {
  const preloaded = hrefsOf(html, SCRIPTS);
  const [sheet = ''] = hrefsOf(html, SHEETS);
  const files: OpeningFiles = {
    boot,
    later: preloaded.filter((href) => !boot.includes(href)),
    sheet,
    ahead,
  };
  const known = JSON.stringify(files).replaceAll('<', String.raw`\u003c`);
  return html
    .replace(SCRIPTS, '')
    .replace(
      HEAD,
      (head) => `${head}${LEFT_TO_FILL}<script>{const PAGE_FILES=${known};${script}}</script>`,
    );
}

/** A built page that runs its script a part at a time, with a frame or a press
 *  let through between two, and that draws what it holds before its style sheets
 *  and its fonts arrive: only the script waits for the sheets. With an `opening`,
 *  the script of that name says what the page asks for, and in which order. The empty
 *  `<meta name="opening">` before it is the place a server may fill with a small copy
 *  of the picture. A page that starts from another script comes back unchanged. */
export function steppedPage(html: string, { parts, opening }: PageStart): string {
  const [script, entry] = ENTRY.exec(html) ?? [];
  if (!script || entry !== parts.at(-1)) {
    return html;
  }
  const drawnLater = [...(html.match(FONTS) ?? []), ...(html.match(STYLES) ?? [])];
  const started = [...drawnLater, stepThrough(parts)].join('');
  const stepped = html
    .replace(FONTS, '')
    .replace(STYLES, '')
    .replace(script, () => started);
  return opening ? openedBy(stepped, opening, parts) : raisePreloads(stepped, parts);
}
