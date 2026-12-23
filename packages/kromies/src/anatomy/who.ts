/** The six Kromies. Each is the whole ring, with the arms and feet of its own segment, whose
 *  soles lean towards the colour of another. `since` is how many seconds of its first move it has
 *  behind it. */
export const KROMIES = {
  coco: { segment: 0, sole: 1, iris: '#8a4a34', since: 0 },
  pop: { segment: 1, sole: 0, iris: '#8a5a1c', since: 5.1 },
  kiwi: { segment: 2, sole: 3, iris: '#1f8a5c', since: 1.7 },
  azu: { segment: 3, sole: 4, iris: '#2b7fd0', since: 8.5 },
  indi: { segment: 4, sole: 3, iris: '#4a4de0', since: 3.4 },
  vio: { segment: 5, sole: 0, iris: '#8b3fe0', since: 6.8 },
} as const;

export type KromieName = keyof typeof KROMIES;
