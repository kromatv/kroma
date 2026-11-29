/** How one line of a listing is set apart: `highlighted` to call it out,
 *  `added` or `removed` for a line of a diff. */
type CodeLineVariant = 'default' | 'highlighted' | 'added' | 'removed';

interface ListedLine {
  text: string;
  variant: CodeLineVariant;
}

const DIFF_MARK: Record<CodeLineVariant, string> = {
  default: ' ',
  highlighted: ' ',
  added: '+',
  removed: '-',
};

function isBlank(line: string | undefined): boolean {
  return line?.trim() === '';
}

function trimBlankLines(lines: readonly string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && isBlank(lines[start])) {
    start += 1;
  }
  while (end > start && isBlank(lines[end - 1])) {
    end -= 1;
  }
  return lines.slice(start, end);
}

function plainListing(text: string): ListedLine[] {
  return trimBlankLines(text.split('\n')).map((line) => ({ text: line, variant: 'default' }));
}

function isDiff(line: ListedLine): boolean {
  return line.variant === 'added' || line.variant === 'removed';
}

function numberLabels(startLine: number, count: number): string[] {
  const digits = String(startLine + count - 1).length;
  return Array.from({ length: count }, (_, at) => String(startLine + at).padStart(digits, ' '));
}

export type { CodeLineVariant, ListedLine };
export { DIFF_MARK, isDiff, numberLabels, plainListing, trimBlankLines };
