import type { CatalogSet } from '@kromatv/i18n-tools';

/** What a command works on, and how it speaks. */
export interface Context {
  /** The checkout. */
  readonly root: string;
  /** The app's own messages, where a flag gets its words. */
  readonly set: CatalogSet;
  readonly print: (text: string) => void;
  /** Asks the person at the terminal, and null where there is nobody. */
  readonly ask: (question: string, suggestion?: string) => string | null;
}
