import type { KromieName } from '@kromatv/kromies';
import { IN_A_SEAT, MOODS, MOVES, PARTS, type Shelf } from './racks';

export const WHO = [
  'coco',
  'pop',
  'kiwi',
  'azu',
  'indi',
  'vio',
] as const satisfies readonly KromieName[];

type Worn = keyof typeof PARTS;

type Thing = (typeof PARTS)[Worn][number];

/** What a reader can choose for a Kromie, by the names that its component gives them. */
export type Outfit = {
  who: (typeof WHO)[number];
  mood: (typeof MOODS)[number]['options'][number];
  move: (typeof MOVES)[number]['options'][number];
} & { [Each in Worn]: (typeof PARTS)[Each][number] | '' };

export type Rack = Exclude<keyof Outfit, 'who'>;

/** What is on each rack, the choice of nothing included. */
export const CHOICES: { [Each in Rack]: readonly Shelf<Outfit[Each]>[] } = {
  mood: MOODS,
  move: MOVES,
  head: [{ options: ['', ...PARTS.head] }],
  face: [{ options: ['', ...PARTS.face] }],
  neck: [{ options: ['', ...PARTS.neck] }],
  hand: [{ options: ['', ...PARTS.hand] }],
  around: [{ options: ['', ...PARTS.around] }],
};

export const FIRST: Outfit = {
  who: 'coco',
  mood: 'joy',
  move: 'wave',
  head: 'Cap',
  face: '',
  neck: '',
  hand: 'Popcorn',
  around: '',
};

const SEATED: ReadonlySet<string> = new Set(IN_A_SEAT);

/** Whether it does this in a seat with arms. */
export function isInASeat({ move }: Outfit): boolean {
  return SEATED.has(move);
}

/** How many things it throws from hand to hand. */
export function thrownIn({ move }: Outfit): number {
  return move === 'juggle' ? 3 : 0;
}

function heldIn(outfit: Outfit): Outfit['hand'] {
  const isInTheWay = outfit.hand === 'Laptop' && isInASeat(outfit);
  return thrownIn(outfit) > 0 || isInTheWay ? '' : outfit.hand;
}

/** The parts it wears, in the order they are written. Someone who juggles has no hand left, and an
 *  armchair leaves no room for a laptop on the ground. */
export function wornIn(outfit: Outfit): Thing[] {
  const { head, face, neck, around } = outfit;
  return [head, face, neck, heldIn(outfit), around].filter((part) => part !== '');
}

function juggledIn(outfit: Outfit): string[] {
  const balls = Array.from({ length: thrownIn(outfit) }, () => '    <Ball />');
  return balls.length > 0 ? ['  <Kromie.Juggled>', ...balls, '  </Kromie.Juggled>'] : [];
}

/** The code that draws it. */
export function written(outfit: Outfit): string {
  const { who, mood, move } = outfit;
  const root = `<Kromie.Root who="${who}" mood="${mood}" move="${move}"`;
  const inside = [...wornIn(outfit).map((part) => `  <Kromie.${part} />`), ...juggledIn(outfit)];
  return inside.length > 0 ? [`${root}>`, ...inside, '</Kromie.Root>'].join('\n') : `${root} />`;
}

/** Another one, left to chance. */
export function another(chance: () => number = Math.random): Outfit {
  const anyOf = <T>(options: readonly T[], otherwise: T): T =>
    options[Math.floor(chance() * options.length)] ?? otherwise;
  const anyOn = <Each extends Rack>(rack: Each): Outfit[Each] =>
    anyOf(
      CHOICES[rack].flatMap(({ options }) => options),
      FIRST[rack],
    );
  return {
    who: anyOf(WHO, FIRST.who),
    mood: anyOn('mood'),
    move: anyOn('move'),
    head: anyOn('head'),
    face: anyOn('face'),
    neck: anyOn('neck'),
    hand: anyOn('hand'),
    around: anyOn('around'),
  };
}
