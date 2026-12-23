/** What a live Kromie does at the top of a page. */
export type KromiePart = 'welcome' | 'think' | 'thank' | 'lost' | 'write' | 'build';

/** The colour of the ring each one is, counted from the top, which also lights its page. */
export const COLOR_OF: Record<KromiePart, number> = {
  welcome: 0,
  build: 1,
  think: 2,
  write: 3,
  lost: 4,
  thank: 5,
};
