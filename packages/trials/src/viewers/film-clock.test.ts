import { expect, it } from 'vitest';
import { fakePictures } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { filmClock, untilFilmIsAt } from './film-clock';
import { fakeHouse } from './house.fixture';
import { FakeTelevision } from './television.fixture';

quickTime();

function watching(...screens: readonly string[]) {
  const left = [...screens];
  const picture = fakePictures(() => (left.length > 1 ? left.shift() : left[0]) ?? '');
  return { app: Object.assign(new FakeTelevision({}), { picture }), house: fakeHouse().house };
}

it('reads the clock the film carries', async () => {
  await expect(filmClock(watching('Paper Boats 00:01:24.833'))).resolves.toBe(84);
});

it('reads a clock whose colons the picture lost', async () => {
  await expect(filmClock(watching('10min H.264 00:01 24.833 0:07'))).resolves.toBe(84);
});

it('reads a clock with something of the player over its end', async () => {
  await expect(filmClock(watching('00:06:40.. 0 RESUMED AT 6:44 Restart'))).resolves.toBe(400);
});

it('waits for a moment of the film, past the screens without one', async () => {
  await expect(untilFilmIsAt(watching('Loading', '00:00:03.1', '00:00:09.0'), 5)).resolves.toBe(9);
});

it('says how long it waited for a moment that never comes, and where the film was', async () => {
  await expect(untilFilmIsAt(watching('Loading', '00:00:03.1'), 5)).rejects.toThrow(
    'never saw the film at 5 seconds, after 40 seconds. It was last at 3 seconds',
  );
});

it('takes the word of the app for a film nobody can see', async () => {
  const app = Object.assign(new FakeTelevision({}), { filmUnseen: () => 'no graphics card' });
  const film = {
    id: 's1',
    username: 'Max',
    itemId: 'i1',
    title: 'Paper Boats',
    year: 2019,
    kind: 'movie',
    season: null,
    episode: null,
    videoLabel: 'SD · H.264',
    audioLabel: 'English',
    subtitle: '',
    bitrate: 1,
    mode: 'direct',
    player: 'KROMA',
    device: 'Mac',
    network: 'LAN',
    ip: '127.0.0.1',
    state: 'playing',
    positionMs: 72_900,
    durationMs: 600_000,
    startedAt: 0,
  };
  const { house } = fakeHouse({ '/admin/sessions': { sessions: [film] } });

  await expect(filmClock({ app, house })).resolves.toBe(72);
});
