/** The span as written, less the indentation the document's own nesting put
 *  there. The first line starts at the token, so only the rest carry it. */
export function dedent(text) {
  const [first, ...rest] = text.split('\n');
  const indents = rest
    .filter((line) => line.trim())
    .map((line) => line.length - line.trimStart().length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return [first, ...rest.map((line) => line.slice(cut))].join('\n').trimEnd();
}
