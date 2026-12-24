import { avatarShelves, avatarWorn, type ShelvedAvatar, sizedImageUrl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

const TILE = 96;

/** The avatars of the server, and which one is chosen: the one worn at `worn`,
 *  the address of the account's picture, until another is picked. */
export function useAvatarChoice(worn: string | null) {
  const t = useT();
  const { imageUrl } = useAppPlatform();
  const client = useSignedInClient();
  const { data, isError } = useQuery(client.query.accounts.avatars());
  const [picked, setPicked] = useState<string | null>(null);

  const rows = data?.rows;
  const shelves = useMemo(
    () =>
      rows
        ? avatarShelves(rows, { t, resolve: (path) => sizedImageUrl(imageUrl(path), TILE) })
        : null,
    [rows, t, imageUrl],
  );
  const value = picked ?? (rows ? avatarWorn(rows, worn) : null);
  const chosen: ShelvedAvatar | undefined = shelves
    ?.flatMap(({ avatars }) => avatars)
    .find(({ id }) => id === value);

  return { shelves, unread: isError, value, onPick: setPicked, chosen, changed: picked !== null };
}
