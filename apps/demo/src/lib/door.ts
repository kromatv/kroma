import { loadSession, type StoredSession, saveSession, User } from '@kromatv/client/accounts';
import { z } from 'zod';

const Entrance = z.object({
  isWatchOnly: z.boolean(),
  session: z.object({ accessToken: z.string().nonempty(), user: User }),
});

const Place = z.object({ isOpen: z.boolean(), isWatchOnly: z.boolean() });
/** Whether this visitor's server still runs, and whether it is the shared one films can only be
 * watched on. */
export type Place = z.infer<typeof Place>;

async function ask(what: string): Promise<unknown> {
  const answer = await fetch(`/_demo/${what}`, { method: 'POST' });
  if (!answer.ok) {
    throw new Error(`the demo answered ${answer.status}`);
  }
  return answer.json();
}

/** Says that the visitor is here, and hears whether their server is. */
export async function sayHere(): Promise<Place> {
  return Place.parse(await ask('here'));
}

/** Says that the page closes, so that the server need not wait long. */
export function sayClosed(): void {
  navigator.sendBeacon('/_demo/closed');
}

async function signIn(): Promise<Place> {
  const { isWatchOnly, session } = Entrance.parse(await ask('enter'));
  localStorage.clear();
  const stored: StoredSession = { ...session, serverUrl: location.origin };
  saveSession(stored);
  return { isOpen: true, isWatchOnly };
}

/** Finds this visitor's server, or gets them a new one and signs this browser in to it. The web
 * app, the admin and the TV app all read that session. */
export async function enter(): Promise<Place> {
  const place = await sayHere();
  return place.isOpen && loadSession()?.serverUrl === location.origin ? place : signIn();
}

/** Deletes this visitor's server with all that was changed on it, and gets them a new one. */
export async function startAgain(): Promise<Place> {
  await ask('leave');
  return signIn();
}
