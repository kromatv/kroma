import type { Kromie, KromieName, Mood, MoveName } from '@kromatv/kromies';

type Part = keyof typeof Kromie;

export const WHO = [
  'coco',
  'pop',
  'kiwi',
  'azu',
  'indi',
  'vio',
] as const satisfies readonly KromieName[];

/** What a reader can choose for a Kromie, by the names that its component gives them. */
export const RACKS = {
  mood: [
    'joy',
    'calm',
    'happy',
    'laugh',
    'love',
    'star',
    'wow',
    'wink',
    'cheeky',
    'think',
    'sad',
    'sleepy',
  ],
  move: ['breathe', 'wave', 'cheer', 'dance', 'think', 'sit'],
  head: ['Cap', 'Beanie', 'Crown', 'Bow', 'Leaf', 'Headphones'],
  face: ['Glasses', 'CinemaGlasses', 'Shades', 'BowTie'],
  hand: ['Popcorn', 'Clapper', 'Remote', 'Phone', 'Tablet', 'Laptop'],
} as const satisfies {
  mood: readonly Mood[];
  move: readonly MoveName[];
  head: readonly Part[];
  face: readonly Part[];
  hand: readonly Part[];
};

export type Rack = keyof typeof RACKS;

export type Outfit = { who: (typeof WHO)[number] } & {
  [Each in Rack]: (typeof RACKS)[Each][number] | (Each extends 'mood' | 'move' ? never : '');
};

/** What is on each rack, the choice of nothing included. */
export const CHOICES: { [Each in Rack]: readonly Outfit[Each][] } = {
  ...RACKS,
  head: ['', ...RACKS.head],
  face: ['', ...RACKS.face],
  hand: ['', ...RACKS.hand],
};

export const FIRST: Outfit = {
  who: 'coco',
  mood: 'joy',
  move: 'wave',
  head: 'Cap',
  face: '',
  hand: 'Popcorn',
};

/** The parts it wears, in the order they are written. */
export function wornIn({ head, face, hand }: Outfit) {
  return [head, face, hand].filter((part) => part !== '');
}

/** The code that draws it. */
export function written(outfit: Outfit): string {
  const { who, mood, move } = outfit;
  const root = `<Kromie.Root who="${who}" mood="${mood}" move="${move}"`;
  const worn = wornIn(outfit).map((part) => `  <Kromie.${part} />`);
  return worn.length > 0 ? [`${root}>`, ...worn, '</Kromie.Root>'].join('\n') : `${root} />`;
}

function anyOf<T>(options: readonly T[], chance: () => number): T | undefined {
  return options[Math.floor(chance() * options.length)];
}

/** Another one, left to chance. */
export function another(chance: () => number = Math.random): Outfit {
  return {
    who: anyOf(WHO, chance) ?? FIRST.who,
    mood: anyOf(CHOICES.mood, chance) ?? FIRST.mood,
    move: anyOf(CHOICES.move, chance) ?? FIRST.move,
    head: anyOf(CHOICES.head, chance) ?? FIRST.head,
    face: anyOf(CHOICES.face, chance) ?? FIRST.face,
    hand: anyOf(CHOICES.hand, chance) ?? FIRST.hand,
  };
}
