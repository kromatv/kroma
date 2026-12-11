/** A folder's own name: the last part of its path, whichever separator the
 *  server's system writes. */
export function folderName(path: string): string {
  const parts = path.split(/[\\/]/).filter((part) => part.length > 0);
  return parts.at(-1) ?? path;
}
