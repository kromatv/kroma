export interface Scene {
  id: string;
  title: string;
  year: number;
  from: number;
  span: number;
  /** The colour its light throws on a room. */
  light: string;
}

const LAST: Scene = {
  id: 'charge',
  title: 'Charge',
  year: 2022,
  from: 22.167,
  span: 3.458,
  light: '#5fd4c4',
};

/** The films the home page plays, in the order the reel holds them. All are open
 *  movies of the Blender Studio, under CC BY. */
export const SCENES: readonly [Scene, ...Scene[]] = [
  { id: 'spring', title: 'Spring', year: 2019, from: 0, span: 6.917, light: '#69a8ea' },
  {
    id: 'sprite-fright',
    title: 'Sprite Fright',
    year: 2021,
    from: 6.917,
    span: 5.541,
    light: '#ffc765',
  },
  {
    id: 'cosmos-laundromat',
    title: 'Cosmos Laundromat',
    year: 2015,
    from: 12.458,
    span: 5.25,
    light: '#ff7fae',
  },
  { id: 'wing-it', title: 'WING IT!', year: 2023, from: 17.708, span: 4.459, light: '#a5c4ff' },
  LAST,
];

/** One thing for each film of the reel, in the same order. */
export function ofEachScene<Made>(make: (scene: Scene) => Made): readonly [Made, ...Made[]] {
  const [first, ...others] = SCENES;
  return [make(first), ...others.map((scene) => make(scene))];
}

export function sceneAt(seconds: number): Scene {
  return SCENES.find(({ from, span }) => seconds < from + span) ?? LAST;
}
