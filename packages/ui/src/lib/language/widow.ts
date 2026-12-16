const LAST_GAP = / (?=\S+\s*$)/u;

/** `text` with its last two words held together by a no-break space, so a
 *  centred block never ends on a line of one word. Text of fewer than three
 *  words, or written without spaces, comes back unchanged. */
export function withoutWidow(text: string): string {
  if (text.trim().split(/\s+/u).length < 3) {
    return text;
  }
  return text.replace(LAST_GAP, ' ');
}
