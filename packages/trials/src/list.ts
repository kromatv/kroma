/** The test list, as a person reads it: what they do on any app, and what must be true. */
export const SECTIONS = [
  {
    title: 'Opening and signing in',
    checks: {
      opens: 'It opens on the first screen',
      'wrong-password': 'A wrong password is refused, in words',
      'signs-in': 'The server is added, and the account signs in',
      reopens: 'Closed and opened again, it is still signed in',
      updates: 'Updated from the released version, it is still signed in and plays a film',
      version: 'It says which version it is',
    },
  },
  {
    title: 'Looking around',
    checks: {
      home: 'Home shows the library: a film at the top, rows under it',
      'film-page': 'A film’s page says its year, its length, its story and its cast',
      'series-page': 'A series’ page has its seasons, and changing season changes the episodes',
      'my-list': 'A film added to My list is in the list, on the app and on the server',
      pages: 'Every page of the menu opens',
      search: 'A few letters find a film',
      letters:
        'On the letters the TV draws itself, a space and a correction work, and the frame goes down to the films and back',
      'other-letters':
        'With other letters, or after letters that find nothing, the frame goes down to a film on screen',
      remote:
        'A title held opens its menu, a held arrow runs along a row, and the remote answers after a visit to the TV’s own home',
      languages: 'In French, then in Arabic from right to left, then back in English',
      administration: 'Every page of the administration opens',
    },
  },
  {
    title: 'Watching',
    checks: {
      plays: 'A film plays: the picture moves, and the server sees it',
      pauses: 'Pause stops the picture, and play goes on',
      jumps: 'Jumping forward lands further in the film',
      subtitles: 'French subtitles show, at the right moment',
      sound: 'The French sound can be chosen',
      window: 'Its window made smaller and moved, then large again, the film goes on in it',
      panels: 'The panel of the subtitles shows over the film, which goes on behind it',
      'film-remote':
        'With the controls hidden, play, pause and the arrows answer, and OK right after Back starts the film again',
      'after-search':
        'After a search, whichever way it was left, OK, a held OK, play and the arrows answer as before',
      moves:
        'In a film the server converts, the seek bar, 10 seconds back or forward and a film gone on with land at the right place, and quickly',
      'moves-kv1': 'The same with the KV1 engine on',
      resumes: 'Left and opened again, the film goes on where it was',
      'next-episode': 'At the end of an episode, the next one starts',
      'hard-film':
        'A 10-bit H.265 film with DTS sound plays, converted by the server if it must be',
      downloads: 'A film downloaded plays with the server away',
    },
  },
  {
    title: 'When things go wrong, and what is new',
    checks: {
      'server-away': 'The server stops and comes back, and the app goes on',
      slideshow: 'The buttons of the new home’s slideshow are whole, and none covers another',
      swipes:
        'On the new home, a swipe turns the slideshow and For you, and a finger going up from a poster scrolls the page',
      'every-switch': 'With every new feature on, home opens and a film plays',
      log: 'Its log holds no crash and no error',
    },
  },
] as const;

type Checks<S> = S extends { readonly checks: infer C } ? keyof C : never;

/** The name of one line of the list. */
export type CheckId = Checks<(typeof SECTIONS)[number]>;

const SENTENCES = new Map<string, string>(SECTIONS.flatMap(({ checks }) => Object.entries(checks)));

/** The sentence of the line called `id`. */
export function sentenceOf(id: CheckId): string {
  return SENTENCES.get(id) ?? id;
}
