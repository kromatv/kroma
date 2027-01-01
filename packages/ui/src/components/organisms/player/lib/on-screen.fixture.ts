import type { OnScreenData } from './on-screen';

const MIN = 60_000;

/** A film of twenty minutes: two people and a song at 2:44, where the fake controller
 * stands, then a third person alone, then a song over nobody. */
export const ON_SCREEN: OnScreenData = {
  cast: [
    {
      id: '1',
      name: 'Ada Moreau',
      tmdbId: 1,
      character: 'Inspector Vane',
      seen: [
        { startMs: MIN, endMs: 4 * MIN },
        { startMs: 10 * MIN, endMs: 12 * MIN },
      ],
    },
    {
      id: '2',
      name: 'Tomas Reyes',
      character: 'Milo',
      seen: [{ startMs: 2 * MIN, endMs: 3 * MIN }],
    },
    { id: '3', name: 'June Park', seen: [{ startMs: 6 * MIN, endMs: 7 * MIN }] },
  ],
  songs: [
    { title: 'Paper Boats', artist: 'The Lanterns', startMs: 2 * MIN, endMs: 5 * MIN },
    { title: 'Last Ferry', startMs: 15 * MIN, endMs: 17 * MIN },
  ],
};
