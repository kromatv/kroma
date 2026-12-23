/** The six Kromies. Each is the whole ring, with the arms and feet of its own segment, whose
 *  soles lean towards the colour of another. */
export const KROMIES = {
  coco: { segment: 0, sole: 1, iris: '#8a4a34' },
  pop: { segment: 1, sole: 0, iris: '#8a5a1c' },
  kiwi: { segment: 2, sole: 3, iris: '#1f8a5c' },
  azu: { segment: 3, sole: 4, iris: '#2b7fd0' },
  indi: { segment: 4, sole: 3, iris: '#4a4de0' },
  vio: { segment: 5, sole: 0, iris: '#8b3fe0' },
} as const;

export type KromieName = keyof typeof KROMIES;
