import { i18n } from './i18n';

/** Keeps what `build` makes of the texts until more of them arrive. */
export function perVersion<T>(build: () => T): () => T {
  let held: { version: number; made: T } | null = null;
  return () => {
    const version = i18n.version();
    if (held?.version !== version) {
      held = { version, made: build() };
    }
    return held.made;
  };
}
