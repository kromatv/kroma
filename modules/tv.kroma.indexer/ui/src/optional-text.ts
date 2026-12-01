/** A field's text, trimmed, or null when nothing is left. */
export function optionalText(text: string): string | null {
  return text.trim() || null;
}
