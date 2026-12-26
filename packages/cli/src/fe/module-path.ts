/** The path of a module id, without the query a plugin hung on it, spelled with `/`. */
export function modulePath(id: string): string {
  return posix(id.replace(/\?.*/s, ''));
}

export function posix(path: string): string {
  return path.replaceAll('\\', '/');
}
