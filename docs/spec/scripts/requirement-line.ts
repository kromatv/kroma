const STATUSES = ['SHIPPED', 'AGREED', 'DRAFT', 'DESIGN, NOT IMPLEMENTED'] as const;

export type Status = (typeof STATUSES)[number];

// A requirement line is an ID token first - `**LIB-4**` - then the rest. Split in
// two so a line that has the ID but a malformed remainder is *reported*, not
// silently skipped like a line that was never a requirement at all.
const REQ_ID = /^\s*(?:[-*]\s+)?\*\*([A-Z][A-Z0-9]*)-(\d+)\*\*(.*)$/;
// (STATUS) - text.  Accept em-dash, en-dash or hyphen as the separator.
const REQ_REST = /^\s*\(([^)]+)\)\s*[—–-]\s*(\S.*)$/;

const FENCE = /^\s*(```|~~~)/;

export interface RequirementLine {
  line: number;
  prefix: string;
  digits: string;
  rest: string;
}

/** The lines that carry a requirement ID, none of them inside a code block. */
export function requirementLines(lines: readonly string[]): RequirementLine[] {
  const found: RequirementLine[] = [];
  let inFence = false;
  for (const [index, raw] of lines.entries()) {
    const id = REQ_ID.exec(raw);
    if (FENCE.test(raw)) {
      inFence = !inFence;
    } else if (id && !inFence) {
      const [, prefix = '', digits = '', rest = ''] = id;
      found.push({ line: index + 1, prefix, digits, rest });
    }
  }
  return found;
}

/** The status and the text after the ID, or why they cannot be read. */
export function statement({
  prefix,
  digits,
  rest,
}: RequirementLine): { status: Status; text: string } | string {
  const written = `${prefix}-${digits}`;
  const [, inBrackets, text = ''] = REQ_REST.exec(rest) ?? [];
  if (inBrackets === undefined) {
    return `"${written}" is not a well-formed requirement line (expected \`**${written}** (STATUS) - text\`)`;
  }
  const named = inBrackets.trim();
  const status = STATUSES.find((known) => known === named);
  return status
    ? { status, text: text.replace(/\s+/g, ' ').trim() }
    : `"${written}" has invalid status "${named}"`;
}
