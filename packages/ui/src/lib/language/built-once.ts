/** `build` run once per key and kept, answering `null` on an engine that refuses it. */
export function builtOnce<K, T>(build: (key: K) => T): (key: K) => T | null {
  const kept = new Map<K, T | null>();
  const attempt = (key: K) => {
    try {
      return build(key);
    } catch {
      return null;
    }
  };
  return (key) => {
    const known = kept.get(key);
    if (known !== undefined) {
      return known;
    }
    const made = attempt(key);
    kept.set(key, made);
    return made;
  };
}
