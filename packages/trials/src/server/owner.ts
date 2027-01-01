import { AuthConfig, AuthResult, SessionResult } from '@kromatv/client/accounts';
import { PlaybackSession } from '@kromatv/client/admin';
import { Screen, ScreenRoster } from '@kromatv/client/diagnostics';
import { z } from 'zod';
import { until } from '../viewers/patience';
import { ask, type Question } from './ask';

/** Who owns the trial server, and signs in on every app. */
export const OWNER = { email: 'owner@kroma.test', username: 'Max', password: 'trial-of-every-app' };

const TOKEN_MS = 5 * 60_000;
const LIBRARY_MS = 180_000;
const Titles = z.array(z.object({ id: z.string(), title: z.string() }));
const Playing = z.object({ sessions: z.array(PlaybackSession) });

/** What the owner asks the server directly, past any app. */
export interface Owner {
  ask<S extends z.ZodType>(path: string, schema: S, question?: Question): Promise<z.infer<S>>;
  tell(path: string, question?: Question): Promise<void>;
}

async function firstVisit(api: string): Promise<AuthResult> {
  const { hasAccounts } = await ask(`${api}/auth/config`, AuthConfig);
  return hasAccounts
    ? ask(`${api}/auth/login`, AuthResult, { body: OWNER })
    : ask(`${api}/auth/register`, AuthResult, { body: OWNER });
}

function tokens(api: string, first: AuthResult): () => Promise<string> {
  let token = first.token;
  let since = Date.now();
  return async () => {
    if (Date.now() - since > TOKEN_MS) {
      const body = { accessToken: first.accessToken };
      ({ token } = await ask(`${api}/auth/token`, SessionResult, { body }));
      since = Date.now();
    }
    return token;
  };
}

/** The owner signed in to the server at `url`, whose account is made on the first visit. */
export async function signInOwner(url: string): Promise<Owner> {
  const api = `${url}/api`;
  const token = tokens(api, await firstVisit(api));
  const owner: Owner = {
    ask: async (path, schema, question) =>
      ask(`${api}${path}`, schema, { ...question, token: await token() }),
    tell: async (path, question) => {
      await owner.ask(path, z.unknown(), { method: 'POST', body: {}, ...question });
    },
  };
  await owner.tell('/admin/setup/end');
  return owner;
}

async function titlesOf(owner: Owner): Promise<z.infer<typeof Titles>> {
  const lists = await Promise.all([owner.ask('/movies', Titles), owner.ask('/shows', Titles)]);
  return lists.flat();
}

/** Resolves once the server lists `count` films and series. */
export async function untilLibraryIsRead(owner: Owner, count: number): Promise<void> {
  const isWhole = async () => (await titlesOf(owner)).length >= count || undefined;
  await until(`the ${count} titles of the library`, LIBRARY_MS, isWhole);
}

/** The server's id of the film or series called `name`. */
export async function titleId(owner: Owner, name: string): Promise<string> {
  const titles = await titlesOf(owner);
  const found = titles.find(({ title }) => title === name);
  if (found === undefined) {
    throw new Error(`the server has no "${name}": ${titles.map(({ title }) => title).join(', ')}`);
  }
  return found.id;
}

const MyList = z.array(z.string());

/** Whether the owner's list, as the server keeps it, has the title called `name`. */
export async function isKept(owner: Owner, name: string): Promise<boolean> {
  const id = await titleId(owner, name);
  return (await owner.ask('/my-list', MyList)).includes(id);
}

/** What plays now on every app signed in to the server. */
export async function playing(owner: Owner): Promise<PlaybackSession[]> {
  return (await owner.ask('/admin/sessions', Playing)).sessions;
}

/** The televisions and computers that can say what they show, by id. */
export async function screens(owner: Owner): Promise<z.infer<typeof ScreenRoster>['screens']> {
  return (await owner.ask('/admin/diagnostics/screens', ScreenRoster)).screens;
}

/** What the app behind `id` shows now. */
export function readScreen(owner: Owner, id: string): Promise<Screen> {
  return owner.ask(`/admin/diagnostics/screens/${encodeURIComponent(id)}`, Screen, {
    method: 'POST',
  });
}
