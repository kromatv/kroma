const QUOTES = new Set(['"', "'", '`']);

function stringEnd(text: string, open: number): number {
  let at = open + 1;
  while (at < text.length && text[at] !== text[open]) {
    at += text[at] === '\\' ? 2 : 1;
  }
  return at;
}

/** The index after the character at `at`, or after the whole string when a
 * string starts there. */
function past(text: string, at: number): number {
  const quoted = QUOTES.has(text.charAt(at));
  return (quoted ? stringEnd(text, at) : at) + 1;
}

export { past };
