/** The path of a module id, without the query a plugin hung on it, spelled with `/`. */
export function modulePath(id: string): string {
  return posix(id.split('?', 1)[0] ?? id);
}

export function posix(path: string): string {
  return path.replaceAll('\\', '/');
}
