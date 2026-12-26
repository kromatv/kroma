import { apiErrorText } from '@kromatv/client';
import type { ArtKind, ArtRole, ChosenArt } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { artKeys, subjectOf } from '#web/features/catalog/artwork/art-subject';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The picture being changed, and the one of TMDB's being kept in its place. */
interface Change {
  role: ArtRole;
  file?: string;
}

/** A title's or a season's pictures, and what changing one is doing. `picking`
 * is the picture of TMDB's being kept. `link` resolves to whether the picture at
 * that address was kept. */
export interface Slots {
  chosen: ChosenArt | undefined;
  busy: ArtRole | null;
  picking: string | null;
  error: string | null;
  upload: (role: ArtRole, picture: Blob) => void;
  link: (role: ArtRole, url: string) => Promise<boolean>;
  offer: (role: ArtRole, file: string) => void;
  reset: (role: ArtRole) => void;
}

function useArtAction(queryKey: readonly unknown[]) {
  const t = useT();
  const queryClient = useQueryClient();
  const [change, setChange] = useState<Change | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const act = async (next: Change, work: () => Promise<unknown>) => {
    setChange(next);
    setFailure(null);
    try {
      await work();
      await queryClient.invalidateQueries({ queryKey });
      return true;
    } catch (e: unknown) {
      setFailure(apiErrorText(e, t('artwork.applyFailed')));
      return false;
    } finally {
      setChange(null);
    }
  };
  return { change, failure, act };
}

/** The pictures of a title or a season, chosen or not, with the upload, the
 * link, TMDB's own and the reset of each slot. A failed change leaves its
 * message in `error`. */
export function useChosenArt(kind: ArtKind, raw: string): Slots {
  const t = useT();
  const { client } = useAuth();
  const art = client.media.chosenArt;
  const subject = subjectOf(kind, raw);
  const keys = artKeys(subject);
  const { data, error: loadError } = useQuery({
    queryKey: keys.chosen,
    queryFn: () => art.get(subject.kind, subject.id),
  });
  const { change, failure, act } = useArtAction(keys.all);
  const slot = (role: ArtRole) => ({ ...subject, role });
  return {
    chosen: data,
    busy: change?.role ?? null,
    picking: change?.file ?? null,
    error: failure ?? (loadError ? apiErrorText(loadError, t('artwork.loadFailed')) : null),
    upload: (role, picture) => void act({ role }, () => art.choose(slot(role), picture)),
    link: (role, url) => act({ role }, () => art.chooseLink(slot(role), url)),
    offer: (role, file) => void act({ role, file }, () => art.chooseOffered(slot(role), file)),
    reset: (role) => void act({ role }, () => art.reset(slot(role))),
  };
}
