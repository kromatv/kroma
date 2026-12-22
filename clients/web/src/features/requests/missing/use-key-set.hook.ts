import { useState } from 'react';

/** A set of row keys held as state, changed by several keys at a time. */
export function useKeySet() {
  const [keys, setKeys] = useState<ReadonlySet<string>>(() => new Set());
  return {
    keys,
    add: (more: readonly string[]) => setKeys((held) => new Set([...held, ...more])),
    drop: (gone: readonly string[]) =>
      setKeys((held) => new Set([...held].filter((key) => !gone.includes(key)))),
    clear: () => setKeys(new Set()),
  };
}
