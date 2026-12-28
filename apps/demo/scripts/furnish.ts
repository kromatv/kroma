import { z } from 'zod';
import { DEMO_ACCOUNT } from '../worker/account.ts';

const MINUTE_MS = 60_000;
const LONGEST_WAIT_MS = 30 * MINUTE_MS;
const BEAT_MS = 10_000;
const BEATS = 9;
const NOBODY_SIGNS_IN_WITH = crypto.randomUUID();

const Films = z.array(z.object({ id: z.string(), title: z.string(), durationMs: z.number() }));
type Film = z.infer<typeof Films>[number];

const Shows = z.array(z.object({ id: z.string() }));
const Libraries = z.object({
  libraries: z.array(z.object({ id: z.string(), kind: z.string() })),
});
const Joined = z.object({ token: z.string() });
const Invitation = z.object({ token: z.string() });
const Jobs = z.object({ jobs: z.array(z.object({ key: z.string(), running: z.boolean() })) });

// What a server does at night with new films. A copy lives too briefly to see one.
const NIGHT_WORK = [
  'pipeline.probe',
  'pipeline.metadata',
  'pipeline.ratings',
  'pipeline.storyboard',
  'pipeline.subtitles',
  'pipeline.markers',
  'pipeline.credits',
  'pipeline.loudness',
  'pipeline.embed',
  'recommendations.refresh',
  'sections.personalize',
  'sections.curate',
];

const NOT_IN_A_DEMO = ['modules', 'backups', 'privacy'];

const SERVER = 'http://127.0.0.1:4040';

interface Question {
  method: 'GET' | 'PATCH' | 'POST' | 'PUT';
  path: string;
  body?: unknown;
}

type Account = (question: Question) => Promise<unknown>;

const as =
  (token?: string): Account =>
  async ({ method, path, body }) => {
    const answer = await fetch(`${SERVER}/api${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: `Bearer ${token}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await answer.text();
    if (!answer.ok) {
      throw new Error(`${method} ${path}: ${answer.status} ${text}`);
    }
    return text ? JSON.parse(text) : null;
  };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(
  what: string,
  isDone: () => Promise<boolean>,
  start = Date.now(),
): Promise<void> {
  const waited = Date.now() - start;
  if (await isDone().catch(() => false)) {
    console.log(`${what}: ${Math.round(waited / 1000)} s`);
    return;
  }
  if (waited > LONGEST_WAIT_MS) {
    throw new Error(`gave up waiting for ${what}`);
  }
  await pause(2000);
  await until(what, isDone, start);
}

const inTurn = <T>(all: readonly T[], act: (one: T) => Promise<unknown>): Promise<unknown> =>
  all.reduce<Promise<unknown>>((earlier, one) => earlier.then(() => act(one)), Promise.resolve());

async function join(body: Record<string, string>): Promise<Account> {
  const joined = await as()({ method: 'POST', path: '/auth/register', body });
  return as(Joined.parse(joined).token);
}

async function claim(): Promise<Account> {
  const nobody = as();
  await until('the server answers', async () => {
    await nobody({ method: 'GET', path: '/health' });
    return true;
  });
  const { email: username, password } = DEMO_ACCOUNT;
  const owner = await join({ email: 'owner@demo.invalid', username, password });
  await owner({ method: 'POST', path: '/admin/setup/end' });
  await inTurn(NOT_IN_A_DEMO, (step) =>
    owner({ method: 'POST', path: `/admin/setup/dismiss/${step}` }),
  );
  await owner({
    method: 'PUT',
    path: '/admin/settings',
    body: {
      serverName: 'KROMA Demo',
      autoUpdate: false,
      watchAutoScan: false,
      moduleRegistryUrl: 'http://modules.kroma.tv/registry.json',
    },
  });
  return owner;
}

async function invite(owner: Account, username: string): Promise<Account> {
  const body = { permissions: ['playback'], expiresInDays: 1 };
  const invited = await owner({ method: 'POST', path: '/invites', body });
  return join({
    email: `${username.toLowerCase()}@demo.invalid`,
    username,
    password: NOBODY_SIGNS_IN_WITH,
    inviteToken: Invitation.parse(invited).token,
  });
}

/** Plays a film up to a part of it, for as long as the history of a server asks to note it. */
async function watch(viewer: Account, film: Film, upTo: number): Promise<void> {
  const sessionId = crypto.randomUUID();
  const { id: itemId, durationMs } = film;
  const end = Math.round(durationMs * upTo);
  const playing = { state: 'playing', mode: 'direct', player: 'web', device: 'Living room TV' };
  await inTurn(
    Array.from({ length: BEATS }, (_, beat) => beat),
    async (beat) => {
      const positionMs = end - (BEATS - beat) * BEAT_MS;
      const body = { sessionId, itemId, positionMs, durationMs, ...playing };
      await viewer({ method: 'POST', path: '/playback/ping', body });
      await pause(BEAT_MS);
    },
  );
  const reached = { positionMs: end, durationMs };
  await viewer({ method: 'PUT', path: `/progress/${itemId}`, body: reached });
  await viewer({ method: 'POST', path: '/playback/stop', body: { sessionId } });
}

async function nameLibraries(owner: Account): Promise<void> {
  const answer = await owner({ method: 'GET', path: '/admin/libraries' });
  await inTurn(Libraries.parse(answer).libraries, ({ id, kind }) => {
    const body = { name: kind === 'tv' ? 'Series' : 'Movies' };
    return owner({ method: 'PATCH', path: `/admin/libraries/${id}`, body });
  });
}

async function filmsOf(owner: Account): Promise<(title: string) => Film> {
  let films: Film[] = [];
  await until('every film is there', async () => {
    films = Films.parse(await owner({ method: 'GET', path: '/movies' }));
    const shows = Shows.parse(await owner({ method: 'GET', path: '/shows' }));
    return films.length === 5 && shows.length === 1;
  });
  return (title) => {
    const film = films.find((one) => one.title === title);
    if (!film) {
      throw new Error(`no film called ${title}`);
    }
    return film;
  };
}

async function run(owner: Account, job: string): Promise<void> {
  await owner({ method: 'POST', path: `/admin/jobs/${job}/run` });
  await until(job, async () => {
    const { jobs } = Jobs.parse(await owner({ method: 'GET', path: '/admin/jobs' }));
    return jobs.every((one) => !one.running);
  });
}

const owner = await claim();
const film = await filmsOf(owner);
const alex = await invite(owner, 'Alex');
const sam = await invite(owner, 'Sam');
await owner({ method: 'POST', path: '/admin/kids', body: { username: 'Lila', level: 7 } });
await nameLibraries(owner);
await Promise.all([
  watch(alex, film('Sintel'), 0.4),
  watch(alex, film('Big Buck Bunny'), 1),
  watch(sam, film('Tears of Steel'), 0.7),
  watch(sam, film('Cosmos Laundromat'), 1),
  watch(owner, film('Elephants Dream'), 0.3),
]);
await owner({ method: 'PUT', path: `/my-list/${film('Sintel').id}` });
await inTurn(NIGHT_WORK, (job) => run(owner, job));
