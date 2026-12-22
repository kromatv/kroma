export interface Scene {
  id: string;
  title: string;
  year: number;
  from: number;
  span: number;
}

const LAST: Scene = { id: 'charge', title: 'Charge', year: 2022, from: 22.167, span: 3.458 };

/** The films the home page plays, in the order the reel holds them. All are open
 *  movies of the Blender Studio, under CC BY. */
export const SCENES: readonly Scene[] = [
  { id: 'spring', title: 'Spring', year: 2019, from: 0, span: 6.917 },
  { id: 'sprite-fright', title: 'Sprite Fright', year: 2021, from: 6.917, span: 5.541 },
  { id: 'cosmos-laundromat', title: 'Cosmos Laundromat', year: 2015, from: 12.458, span: 5.25 },
  { id: 'wing-it', title: 'WING IT!', year: 2023, from: 17.708, span: 4.459 },
  LAST,
];

export function sceneAt(seconds: number): Scene {
  return SCENES.find(({ from, span }) => seconds < from + span) ?? LAST;
}

/** How much of a scene has played, from 0 to 1. */
export function played({ from, span }: Pick<Scene, 'from' | 'span'>, seconds: number): number {
  return Math.min(1, Math.max(0, (seconds - from) / span));
}
