import type { Kromie, Mood, MoveName } from '@kromatv/kromies';

type Part = keyof typeof Kromie;

/** What the moods and the moves are sorted into. */
export type Kind =
  | 'glad'
  | 'fond'
  | 'playful'
  | 'quiet'
  | 'uneasy'
  | 'unhappy'
  | 'everyday'
  | 'joys'
  | 'dances'
  | 'music'
  | 'pastimes'
  | 'sorrows'
  | 'fun'
  | 'seated';

/** Choices that stand together, with a name when there are others beside them. */
export interface Shelf<T extends string> {
  kind?: Kind;
  options: readonly T[];
}

/** Every face it can make. */
export const MOODS = [
  {
    kind: 'glad',
    options: [
      'joy',
      'calm',
      'happy',
      'laugh',
      'delighted',
      'proud',
      'tickled',
      'singing',
      'star',
      'wink',
    ],
  },
  { kind: 'fond', options: ['love', 'kiss', 'shy', 'puppy', 'purr', 'kitty'] },
  { kind: 'playful', options: ['cheeky', 'silly', 'smug', 'yum', 'determined'] },
  { kind: 'quiet', options: ['think', 'zen', 'sleepy', 'tired', 'bored', 'yawn'] },
  {
    kind: 'uneasy',
    options: ['wow', 'shock', 'scared', 'nervous', 'confused', 'suspicious', 'dizzy', 'ouch'],
  },
  { kind: 'unhappy', options: ['sad', 'cry', 'tears', 'angry', 'grumpy'] },
] as const satisfies readonly Shelf<Mood>[];

/** The moves for a seat with arms. */
export const IN_A_SEAT = [
  'lounge',
  'groove',
  'hail',
  'marvel',
  'nap',
] as const satisfies readonly MoveName[];

/** All it can do. */
export const MOVES = [
  {
    kind: 'everyday',
    options: ['wave', 'breathe', 'stand', 'cheer', 'dance', 'juggle', 'think', 'sit'],
  },
  {
    kind: 'joys',
    options: [
      'clap',
      'hop',
      'hurray',
      'victory',
      'flex',
      'salute',
      'hug',
      'heart',
      'kiss',
      'blush',
      'peekaboo',
    ],
  },
  {
    kind: 'dances',
    options: [
      'disco',
      'twist',
      'hula',
      'robot',
      'slide',
      'charleston',
      'jacks',
      'pump',
      'rally',
      'roll',
      'strut',
    ],
  },
  { kind: 'music', options: ['sing', 'riff', 'drum', 'conduct'] },
  {
    kind: 'pastimes',
    options: ['munch', 'sip', 'play', 'present', 'hush', 'yawn', 'bask', 'doze', 'meditate'],
  },
  {
    kind: 'sorrows',
    options: [
      'droop',
      'sulk',
      'sob',
      'slump',
      'stomp',
      'facepalm',
      'fidget',
      'quiver',
      'tremble',
      'hide',
      'gasp',
      'reel',
      'shrug',
      'ache',
    ],
  },
  {
    kind: 'fun',
    options: [
      'aim',
      'chicken',
      'dab',
      'glide',
      'swim',
      'lurch',
      'sneak',
      'reign',
      'paws',
      'rub',
      'wiggle',
      'sneeze',
    ],
  },
  { kind: 'seated', options: IN_A_SEAT },
] as const satisfies readonly Shelf<MoveName>[];

/** All it can wear and hold, by where that goes. */
export const PARTS = {
  head: ['Cap', 'Beanie', 'Crown', 'PartyHat', 'Bow', 'Leaf', 'Headphones'],
  face: ['Glasses', 'CinemaGlasses', 'Shades'],
  neck: ['BowTie', 'Cape'],
  hand: [
    'Popcorn',
    'Balloon',
    'Camera',
    'Clapper',
    'Coconut',
    'Cupcake',
    'Gamepad',
    'Heart',
    'IceCream',
    'Laptop',
    'MagnifyingGlass',
    'Microphone',
    'Mug',
    'Phone',
    'Pizza',
    'Remote',
    'Tablet',
    'Trophy',
    'Wand',
  ],
  around: ['Confetti', 'Hearts', 'Notes', 'Question', 'Snooze', 'Sparkles', 'Stars', 'Steam'],
} as const satisfies Record<string, readonly Part[]>;
