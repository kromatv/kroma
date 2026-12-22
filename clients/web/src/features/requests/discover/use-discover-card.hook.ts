import type { DiscoverEntry } from '@kromatv/client/discovery';
import type { SubjectId } from '@kromatv/client/media';
import type { RequestStatus } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { type CardMarks, cardActions } from '#web/features/requests/discover/card-actions';
import { heldId } from '#web/features/requests/discover/held-id';
import { savedTitleId } from '#web/shared/lib/catalog/saved-title-id';
import { useRefusalNotice } from '#web/shared/lib/connection/use-refusal-notice.hook';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useMyList } from '#web/shared/lib/providers/mylist';
import { useWatched } from '#web/shared/lib/providers/watched';
import type { PosterAction } from '#web/shared/ui/posters/poster-action-bar.component';

function useTitleRequest({ kind, tmdbId, requestStatus }: DiscoverEntry) {
  const { client } = useAuth();
  const [sending, setSending] = useState(false);
  const sayRefused = useRefusalNotice('discover.requestFailed');
  const [status, setStatus] = useState(requestStatus);
  const [seen, setSeen] = useState(requestStatus);
  if (seen !== requestStatus) {
    setSeen(requestStatus);
    setStatus(requestStatus);
  }
  const send = async () => {
    setSending(true);
    await client.requests
      .create({ kind, tmdbId, seasons: null })
      .then((request) => setStatus(request.status), sayRefused);
    setSending(false);
  };
  return { status, sending, send: () => void send() };
}

function useMarks(id: SubjectId | null): CardMarks | null {
  const { isWatched, toggleWatched } = useWatched();
  const { inList, toggle } = useMyList();
  if (id === null) {
    return null;
  }
  return {
    listed: inList(id),
    seen: isWatched(id),
    toggleListed: () => toggle(id),
    toggleSeen: () => toggleWatched(id),
  };
}

interface DiscoverCardState {
  status: RequestStatus | null;
  seen: boolean;
  actions: PosterAction[];
}

/** Where a title to discover stands for the reader, and what its card offers: a
 * request while nobody has made one, its place on their list, its watched mark. */
export function useDiscoverCard(entry: DiscoverEntry): DiscoverCardState {
  const t = useT();
  const held = heldId(entry);
  const { status: asked, ...request } = useTitleRequest(entry);
  const marks = useMarks(savedTitleId(entry.kind, held, entry.tmdbId));
  const status = held ? 'available' : asked;
  return {
    status,
    seen: marks?.seen === true,
    actions: cardActions(t, { request: status ? null : request, marks }),
  };
}
