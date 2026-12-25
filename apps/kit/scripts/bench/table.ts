/** `1.4 kB`, from bytes. */
export const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;

/** How far `after` is from `before`, `-12.5%`. */
export function change(before: number, after: number): string {
  const share = before === 0 ? 0 : (after - before) / before;
  return `${share > 0 ? '+' : ''}${(share * 100).toFixed(1)}%`;
}

const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;

/** A table in Markdown, its first column text and the others numbers. */
export function table(head: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const rule = head.map((_, at) => (at === 0 ? '---' : '---:'));
  return [line(head), line(rule), ...rows.map(line)];
}
