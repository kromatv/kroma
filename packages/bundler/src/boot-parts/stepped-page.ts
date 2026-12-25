import { raisePreloads } from '../prerender/entry-preload.ts';

const ENTRY = /<script type="module" async="" src="([^"]+)"><\/script>/;
const STYLES = /<link rel="stylesheet"[^>]*>/g;

const NEXT_TASK =
  'globalThis.scheduler?.yield?()=>scheduler.yield():()=>new Promise((done)=>setTimeout(done))';

const stepThrough = (parts: readonly string[]) =>
  `<script type="module">const next=${NEXT_TASK};for(const part of ${JSON.stringify(parts)}){await import(part);await next()}</script>`;

/** A built page that runs its script a part at a time, with a frame or a press
 *  let through between two, and that draws what it holds before its style sheets
 *  arrive: only the script waits for them. `parts` are the addresses of the
 *  parts in the order they run, the entry last. A page that starts from another
 *  script comes back unchanged. */
export function steppedPage(html: string, parts: readonly string[]): string {
  const [script, entry] = ENTRY.exec(html) ?? [];
  if (!script || entry !== parts.at(-1)) {
    return html;
  }
  const styles = html.match(STYLES) ?? [];
  const started = [...styles, stepThrough(parts)].join('');
  return raisePreloads(
    html.replace(STYLES, '').replace(script, () => started),
    parts,
  );
}
