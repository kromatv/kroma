// Three markers in a message: [link] the words that lead somewhere, `mono` code, *bright*
// full-strength text.

export type RichToken =
  | { kind: 'text'; value: string }
  | { kind: 'link'; value: string }
  | { kind: 'code'; value: string }
  | { kind: 'bright'; value: string };

const PATTERNS: ReadonlyArray<{ open: string; close: string; kind: RichToken['kind'] }> = [
  { open: '[', close: ']', kind: 'link' },
  { open: '`', close: '`', kind: 'code' },
  { open: '*', close: '*', kind: 'bright' },
];

/**
 * Split a message into styled runs. Pure, so it is unit-tested directly and can
 * run during the prerender with no DOM.
 */
export function parseRich(text: string): RichToken[] {
  const tokens: RichToken[] = [];
  let plain = '';

  const flush = () => {
    if (plain) {
      tokens.push({ kind: 'text', value: plain });
      plain = '';
    }
  };

  let i = 0;
  while (i < text.length) {
    const char = text[i] as string;
    const pattern = PATTERNS.find((p) => p.open === char);

    if (pattern) {
      const end = text.indexOf(pattern.close, i + 1);
      // An unclosed marker is literal text.
      if (end > i + 1) {
        flush();
        tokens.push({ kind: pattern.kind, value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    plain += char;
    i += 1;
  }

  flush();
  return tokens;
}

/** The message with every marker stripped, for an `alt`, a `title` or any other
 *  place that takes a plain string and cannot render runs. */
export function plainRich(text: string): string {
  return parseRich(text)
    .map((t) => t.value)
    .join('');
}
