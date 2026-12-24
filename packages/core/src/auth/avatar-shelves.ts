import { type AvatarRow, movingAvatar } from '@kromatv/client/accounts';
import type { MessageKey, Translate } from '@kromatv/i18n';

const TITLES: ReadonlyMap<string, MessageKey> = new Map([
  ['hello', 'account.avatarRow.hello'],
  ['party', 'account.avatarRow.party'],
  ['films', 'account.avatarRow.films'],
  ['feelings', 'account.avatarRow.feelings'],
  ['easy', 'account.avatarRow.easy'],
  ['fun', 'account.avatarRow.fun'],
]);

/** One avatar as a picker draws it: what it is called for those who hear the
 * page, its picture, and the same picture moving. */
export interface ShelvedAvatar {
  id: string;
  label: string;
  url: string;
  src: string | null;
  motion: string | null;
}

/** Avatars that go together, under their title. */
export interface AvatarShelf {
  id: string;
  title: string;
  avatars: ShelvedAvatar[];
}

/** The avatars of a server as a picker draws them. `resolve` turns a path of
 * the server into an address. A row this client has no title for, from a server
 * newer than it, goes under the name of the whole choice. */
export function avatarShelves(
  rows: readonly AvatarRow[],
  { t, resolve }: { t: Translate; resolve: (path: string) => string | null },
): AvatarShelf[] {
  return rows.map(({ id, avatars }) => {
    const title = t(TITLES.get(id) ?? 'auth.chooseAvatar');
    return {
      id,
      title,
      avatars: avatars.map((avatar, index) => {
        const src = resolve(avatar.url);
        const label = t('account.avatarNumber', { group: title, number: index + 1 });
        return { ...avatar, label, src, motion: movingAvatar(src) };
      }),
    };
  });
}

/** Which avatar an account wears, by the address of its picture: null for a
 * photo and for none. */
export function avatarWorn(
  rows: readonly AvatarRow[],
  avatarUrl: string | null | undefined,
): string | null {
  const all = rows.flatMap(({ avatars }) => avatars);
  return all.find(({ url }) => url === avatarUrl)?.id ?? null;
}
