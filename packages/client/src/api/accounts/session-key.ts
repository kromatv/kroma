import { readRaw, type SessionStorage } from '../../core/session/storage';

export const SESSION_KEY = 'kroma.session';

/** Whether a session is kept on this device, without reading what it holds:
 *  what a page can ask before its app has loaded. */
export function holdsSession(backend?: SessionStorage | null): boolean {
  return readRaw(SESSION_KEY, backend) !== null;
}

/** Whether the session kept on this device is `userId`'s, found in it as text:
 *  what a page can ask before its app has loaded. */
export function isSessionOf(userId: string, backend?: SessionStorage | null): boolean {
  return readRaw(SESSION_KEY, backend)?.includes(JSON.stringify(userId)) ?? false;
}

/** The access token of the session kept on this device, found in it as text:
 *  what a page can ask before its app has loaded. */
export function accessTokenHere(backend?: SessionStorage | null): string | undefined {
  return /"accessToken":"([^"\\]+)"/.exec(readRaw(SESSION_KEY, backend) ?? '')?.[1];
}
