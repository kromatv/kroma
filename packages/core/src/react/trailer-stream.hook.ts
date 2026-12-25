import type { KromaClient } from '@kromatv/client';
import type { TmdbKind } from '@kromatv/client/discovery';
import type { Trailer, TrailerPreparation } from '@kromatv/client/trailers';
import { useEffect, useMemo, useState } from 'react';

type TrailerState = TrailerPreparation['status'];

/** The trailer of one title. */
export interface TitleTrailer {
  kind: TmdbKind;
  tmdbId: number;
  trailer: Trailer;
}

/** What a trailer player is given: the trailer, and the title it belongs to. */
export interface TrailerPlayerProps extends TitleTrailer {
  title: string;
  onClose: () => void;
}

const POLL_MS = 1000;

function follow(
  prepare: () => Promise<{ status: TrailerState }>,
  onState: (state: TrailerState) => void,
) {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settle = (state: TrailerState) => {
    if (cancelled) {
      return;
    }
    onState(state);
    if (state === 'preparing') {
      timer = setTimeout(ask, POLL_MS);
    }
  };
  const ask = () => {
    prepare().then(
      ({ status }) => settle(status),
      () => settle('failed'),
    );
  };
  ask();
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}

/** Follows one trailer from the press of its button to the moment it plays:
 * asks the server to fetch it, then asks again every second while it is
 * `preparing`. A request that fails reads as `failed`. `src` is null until the
 * trailer is `ready`. */
export function useTrailerStream(client: KromaClient, { kind, tmdbId, trailer }: TitleTrailer) {
  const { trailers } = client;
  const { video } = trailer;
  const [answer, setAnswer] = useState<{ video: string; state: TrailerState } | null>(null);
  useEffect(
    () =>
      follow(
        () => trailers.prepare(kind, tmdbId, video),
        (state) => setAnswer({ video, state }),
      ),
    [trailers, kind, tmdbId, video],
  );

  const state = answer?.video === video ? answer.state : 'preparing';
  const src = useMemo(
    () => (state === 'ready' ? trailers.streamUrl(kind, tmdbId, video) : null),
    [state, trailers, kind, tmdbId, video],
  );
  return { state, src };
}
