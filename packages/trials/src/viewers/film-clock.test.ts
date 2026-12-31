import { expect, it } from 'vitest';
import { filmClock } from './film-clock';
import { fakeHouse } from './house.fixture';
import { FakeTelevision } from './television.fixture';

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
