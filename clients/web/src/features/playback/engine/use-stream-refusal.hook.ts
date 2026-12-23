import { streamRefusal } from '@kromatv/core';
import { useCallback, useRef, useState } from 'react';
import type { StreamFailure } from '#web/features/playback/engine/stream-failure';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export interface StreamRefusal {
  failure: StreamFailure | null;
  setFailure: (failure: StreamFailure | null) => void;
  /** Moves each time a new session makes the stream worth asking for again. */
  renewals: number;
  refused: (status: number, resumeAt?: number) => void;
  /** The server took the last request, so the next 401 may renew once more. */
  accepted: () => void;
}

function useRenewals(restartAt: (absSec: number) => void) {
  const [renewals, setRenewals] = useState(0);
  const askAgain = useCallback(
    (resumeAt?: number) => {
      if (resumeAt !== undefined) {
        restartAt(resumeAt);
      }
      setRenewals((count) => count + 1);
    },
    [restartAt],
  );
  return { renewals, askAgain };
}

/** What a refused stream comes to. The first 401 renews the session, and with it
 * the media ticket, then `restartAt` moves to `resumeAt` when the refusal came
 * mid-film. Any other refusal, or a second 401 in a row, is the failure. */
export function useStreamRefusal(restartAt: (absSec: number) => void): StreamRefusal {
  const { client } = useWebRuntime();
  const [failure, setFailure] = useState<StreamFailure | null>(null);
  const { renewals, askAgain } = useRenewals(restartAt);
  const renewed = useRef(false);

  const refused = useCallback(
    (status: number, resumeAt?: number) => {
      const refusal = streamRefusal(status);
      if (refusal !== 'denied' || renewed.current) {
        setFailure((known) => refusal ?? known);
        return;
      }
      renewed.current = true;
      void client
        .refreshSession()
        .then((token) => (token ? askAgain(resumeAt) : setFailure('denied')));
    },
    [client, askAgain],
  );
  const accepted = useCallback(() => {
    renewed.current = false;
  }, []);

  return { failure, setFailure, renewals, refused, accepted };
}
