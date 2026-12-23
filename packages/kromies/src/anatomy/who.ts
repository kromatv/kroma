/** The six Kromies. Each is the whole ring, with the arms and feet of its own segment. */
export const KROMIES = {
  coco: { segment: 0, iris: '#8a4a34' },
  pop: { segment: 1, iris: '#8a5a1c' },
  kiwi: { segment: 2, iris: '#1f8a5c' },
  azu: { segment: 3, iris: '#2b7fd0' },
  indi: { segment: 4, iris: '#4a4de0' },
  vio: { segment: 5, iris: '#8b3fe0' },
} as const;

export type KromieName = keyof typeof KROMIES;
