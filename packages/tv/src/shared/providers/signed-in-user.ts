import { type StoredSession, User } from '@kromatv/client/accounts';

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, at) => value === b[at]);
  }
  return a === b;
}

function sameUser(a: User, b: User): boolean {
  const before: Record<string, unknown> = a;
  const after: Record<string, unknown> = b;
  return Object.keys(User.shape).every((field) => sameValue(before[field], after[field]));
}

/** `current` with what the server now says of its user. The same object when nothing
 * changed, or when `user` is somebody else: a fresh one would re-run every consumer's
 * refresh for nothing. */
export function withUser(current: StoredSession | null, user: User): StoredSession | null {
  if (!current || current.user.id !== user.id || sameUser(current.user, user)) {
    return current;
  }
  return { ...current, user };
}
