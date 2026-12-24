import type { AvatarRow, User } from '@kromatv/client/accounts';
import { avatarShelves, avatarWorn } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useMemo, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';
import { useAuth } from '#tv/shared/providers/auth';
import { type Ask, useAnswer } from '#tv/shared/use-answer.hook';

const askAvatars: Ask<'avatars', AvatarRow[]> = async ({ accounts }) =>
  (await accounts.avatars()).rows;

interface Asked {
  id: string;
  failed: boolean;
}

function useWear() {
  const client = useClient();
  const { updateUser } = useAuth();
  const [asked, setAsked] = useState<Asked | null>(null);
  const wear = async (id: string) => {
    setAsked({ id, failed: false });
    try {
      updateUser((await client.accounts.update({ avatar: id })).user);
      setAsked(null);
    } catch {
      setAsked({ id, failed: true });
    }
  };
  return { putOn: asked?.failed ? null : asked?.id, failed: asked?.failed === true, wear };
}

/** The avatars of the server with their pictures `width` wide, the one `user`
 * wears, and `wear`, which puts another on at once and takes it back when the
 * server refuses it. */
export function useAvatarChange(user: User, width: number) {
  const t = useT();
  const { artwork } = useClient().media;
  const { value: rows, error } = useAnswer(askAvatars, 'avatars');
  const { putOn, failed, wear } = useWear();
  const shelves = useMemo(
    () =>
      rows ? avatarShelves(rows, { t, resolve: (path) => artwork.resolve(path, width) }) : null,
    [rows, t, artwork, width],
  );
  const worn = rows ? avatarWorn(rows, user.avatarUrl) : null;
  return { shelves, unread: error !== null, value: putOn ?? worn, failed, wear };
}
