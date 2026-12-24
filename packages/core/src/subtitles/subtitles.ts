// WebVTT parsing + active-cue lookup for the clients' own subtitle renderers:
// cross-origin <track> cues never load, so each client parses the VTT itself.

// Image subs (PGS/VobSub) are absent because they cannot render in a <track>.
const TEXT_SUB_CODECS = new Set(['subrip', 'srt', 'ass', 'ssa', 'mov_text', 'webvtt', 'vtt']);

export function isTextSubtitle(codec: string): boolean {
  return TEXT_SUB_CODECS.has(codec);
}

export interface Cue {
  start: number;
  end: number;
  text: string;
}

function clean(text: string): string {
  return stripPairs(stripPairs(text, '<', '>'), '{', '}').trim();
}

function stripPairs(text: string, open: string, close: string): string {
  if (!text.includes(open)) {
    return text;
  }
  const kept: string[] = [];
  const opened: number[] = [];
  for (const ch of text) {
    if (ch === open) {
      opened.push(kept.length);
      kept.push(ch);
    } else if (ch === close && opened.length > 0) {
      kept.length = opened.pop() ?? kept.length;
    } else {
      kept.push(ch);
    }
  }
  return kept.join('');
}

function parseTs(ts: string): number {
  const parts = ts.replace(',', '.').split(':').map(Number);
  return parts.reduce((acc, p) => acc * 60 + (Number.isFinite(p) ? p : 0), 0);
}

const TIMING = '-->';

const timeIn = (side: string): number => parseTs(side.trim().split(/\s+/)[0] ?? '');

function parseCue(block: string): Cue | null {
  const lines = block.split('\n');
  const at = lines.findIndex((line) => line.includes(TIMING));
  const [start = 0, end = 0] = (lines[at] ?? '').split(TIMING).map(timeIn);
  if (end <= start) {
    return null;
  }
  const text = clean(lines.slice(at + 1).join('\n'));
  return text ? { start, end, text } : null;
}

/** Parses WebVTT into cues sorted by start time. */
export function parseVtt(raw: string): Cue[] {
  return raw
    .replaceAll('\r', '')
    .split('\n\n')
    .map(parseCue)
    .filter((cue) => cue !== null)
    .sort((x, y) => x.start - y.start);
}

const MAX_CUES_AT_ONCE = 2;

/** What to draw `t` seconds in, empty between two cues. Of the cues on screen at
 *  once the two that began first are drawn, the later one on top. */
export function cueTextAt(cues: Cue[], t: number): string {
  const running = cues.filter(({ start, end }) => start <= t && t < end).map(({ text }) => text);
  return [...new Set(running)].slice(0, MAX_CUES_AT_ONCE).reverse().join('\n');
}
