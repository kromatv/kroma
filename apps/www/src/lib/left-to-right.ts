/** Keeps `.dmg` or `18.6 MB` in its own order inside a sentence that is read from right to left. */
export const leftToRight = (text: string) => `\u2066${text}\u2069`;
