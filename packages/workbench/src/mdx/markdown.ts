// No dependency: remark and marked emit a DOM, which a television does not have. What is not
// closed stays literal.

/** An inline span's kind. `link` is the only one carrying a `href`. */
type Mark = 'plain' | 'bold' | 'code' | 'link';

interface Segment {
  text: string;
  mark: Mark;
  href?: string;
}

/** One block of prose, in document order. */
type Block =
  | { kind: 'heading'; level: 1 | 2; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'code'; code: string; lang?: string };

// Scanned by hand, with a window for the closing mark: a pattern would scan again from every `[`.
const SPAN = 400;

const WHITESPACE = /\s/;

// Sliced, as `indexOf` alone would walk to the end of the line.
function within(text: string, needle: string, from: number): number {
  const at = text.slice(from, from + SPAN + needle.length).indexOf(needle);
  return at === -1 ? -1 : from + at;
}

function codeSpan(text: string, at: number): number {
  const close = within(text, '`', at + 1);
  return close === -1 || close === at + 1 ? -1 : close + 1;
}

// A lone `*` inside is not bold.
function boldSpan(text: string, at: number): number {
  if (!text.startsWith('**', at)) {
    return -1;
  }
  const close = within(text, '**', at + 2);
  if (close === -1 || close === at + 2) {
    return -1;
  }
  return text.slice(at + 2, close).includes('*') ? -1 : close + 2;
}

interface Link {
  end: number;
  label: string;
  href: string;
}

function linkSpan(text: string, at: number): Link | null {
  const close = within(text, ']', at + 1);
  if (close === -1 || close === at + 1 || text[close + 1] !== '(') {
    return null;
  }
  const paren = within(text, ')', close + 2);
  if (paren === -1 || paren === close + 2) {
    return null;
  }
  const href = text.slice(close + 2, paren);
  if (WHITESPACE.test(href)) {
    return null;
  }
  return { end: paren + 1, label: text.slice(at + 1, close), href };
}

/** The inline spans of one line of prose, in order. */
function segments(text: string): Segment[] {
  const out: Segment[] = [];
  let plain = '';
  const flush = () => {
    if (plain) {
      out.push({ text: plain, mark: 'plain' });
    }
    plain = '';
  };

  let at = 0;
  while (at < text.length) {
    const char = text[at];
    if (char === '`') {
      const end = codeSpan(text, at);
      if (end !== -1) {
        flush();
        out.push({ text: text.slice(at + 1, end - 1), mark: 'code' });
        at = end;
        continue;
      }
    } else if (char === '*') {
      const end = boldSpan(text, at);
      if (end !== -1) {
        flush();
        out.push({ text: text.slice(at + 2, end - 2), mark: 'bold' });
        at = end;
        continue;
      }
    } else if (char === '[') {
      const link = linkSpan(text, at);
      if (link) {
        flush();
        out.push({ text: link.label, mark: 'link', href: link.href });
        at = link.end;
        continue;
      }
    }
    plain += char;
    at += 1;
  }

  flush();
  return out;
}

const FENCE = /^```(\S*)$/;
const HEADING = /^(#{1,2})\s+(\S.*)$/;
const BULLET = /^-\s+(\S.*)$/;

function closingFence(lines: readonly string[], from: number): number {
  for (let at = from; at < lines.length; at += 1) {
    if ((lines[at] as string).trim().startsWith('```')) {
      return at;
    }
  }
  return -1;
}

interface Fenced {
  block: Block;
  next: number;
}

function fencedBlock(line: string, lines: readonly string[], from: number): Fenced | null {
  const fence = FENCE.exec(line);
  if (!fence) {
    return null;
  }
  const end = closingFence(lines, from);
  // So a stray ``` cannot swallow the rest of the page.
  if (end === -1) {
    return null;
  }
  const code = lines.slice(from, end).join('\n');
  return {
    block: { kind: 'code', code, ...(fence[1] ? { lang: fence[1] } : null) },
    next: end + 1,
  };
}

function headingBlock(line: string): Block | null {
  const heading = HEADING.exec(line);
  if (!heading?.[1] || !heading[2]) {
    return null;
  }
  return { kind: 'heading', level: heading[1].length === 1 ? 1 : 2, text: heading[2] };
}

function bulletItem(line: string): string | null {
  return BULLET.exec(line)?.[1] ?? null;
}

interface Pending {
  paragraph(line: string): void;
  item(text: string): void;
  flush(): void;
}

function pendingBlocks(out: Block[]): Pending {
  let para: string[] = [];
  let items: string[] = [];

  const flushParagraph = () => {
    if (para.length > 0) {
      out.push({ kind: 'paragraph', text: para.join(' ') });
    }
    para = [];
  };
  const flushList = () => {
    if (items.length > 0) {
      out.push({ kind: 'list', items });
    }
    items = [];
  };

  return {
    paragraph(line) {
      flushList();
      para.push(line);
    },
    item(text) {
      flushParagraph();
      items.push(text);
    },
    flush() {
      flushParagraph();
      flushList();
    },
  };
}

/** The document as blocks. Consecutive non-blank lines join into one paragraph,
 * the way a soft-wrapped markdown file means them to. */
function blocks(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  const pending = pendingBlocks(out);

  let at = 0;
  while (at < lines.length) {
    const line = (lines[at] as string).trim();
    at += 1;

    const fenced = fencedBlock(line, lines, at);
    if (fenced) {
      pending.flush();
      out.push(fenced.block);
      at = fenced.next;
      continue;
    }

    if (!line) {
      pending.flush();
      continue;
    }

    const heading = headingBlock(line);
    if (heading) {
      pending.flush();
      out.push(heading);
      continue;
    }

    const item = bulletItem(line);
    if (item) {
      pending.item(item);
    } else {
      pending.paragraph(line);
    }
  }

  pending.flush();
  return out;
}

export type { Block, Mark, Segment };
export { blocks, segments };
