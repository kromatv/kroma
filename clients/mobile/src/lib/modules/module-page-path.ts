/** The module page path a catch-all route segment names. */
export function modulePagePath(segments: string | readonly string[] | undefined): string {
  return [segments ?? []].flat().join('/');
}
