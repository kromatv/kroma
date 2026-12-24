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

type CueHit = { text: string; index: number };

function walkForwardCue(cues: Cue[], t: number, hint: number): CueHit | null {
  for (let i = hint + 1; i < cues.length && i <= hint + 3; i++) {
    const c = cues[i];
    if (!c) {
      continue;
    }
    if (t < c.start) {
      return { text: '', index: hint };
    }
    if (t <= c.end) {
      return { text: c.text, index: i };
    }
  }
  return null;
}

function binarySearchCue(cues: Cue[], t: number): CueHit {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = cues[mid];
    if (!c) {
      break;
    }
    if (t < c.start) {
      hi = mid - 1;
    } else if (t > c.end) {
      lo = mid + 1;
    } else {
      return { text: c.text, index: mid };
    }
  }
  return { text: '', index: Math.max(0, lo - 1) };
}

/** `hint` is the index this returned last time; passing it back keeps normal
 *  playback O(1) amortised, and a seek re-syncs with a binary search. */
export function activeCueText(cues: Cue[], t: number, hint: number): CueHit {
  if (cues.length === 0) {
    return { text: '', index: 0 };
  }

  const cur = cues[hint];
  if (cur && t >= cur.start && t <= cur.end) {
    return { text: cur.text, index: hint };
  }
  if (cur && t > cur.end) {
    const forward = walkForwardCue(cues, t, hint);
    if (forward) {
      return forward;
    }
  }
  return binarySearchCue(cues, t);
}
