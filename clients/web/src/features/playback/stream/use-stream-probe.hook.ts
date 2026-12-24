import type { ItemId } from '@kromatv/client/media';
import { decodableVideoCodecs, type EngineDecision, streamRefusal } from '@kromatv/core';
import { useCallback, useEffect, useState } from 'react';
import { type StreamClock, streamClock } from '#web/features/playback/stream/stream-clock';
import { askStream } from '#web/features/playback/stream/ask-stream';
import type { ReadMaster } from '#web/features/playback/engine/read-master';
import type { StreamFailure } from '#web/features/playback/engine/stream-failure';
import { useStreamRefusal } from '#web/features/playback/engine/use-stream-refusal.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

interface ProbeInput {
  itemId: ItemId;
  decision: EngineDecision;
  throughShaka: boolean;
  anchor: number;
  audioIndex: number;
  booted: boolean;
  /** Moves each time the stream is wanted again as it is. */
  openings: number;
  restartAt: (absSec: number) => void;
}

export interface StreamProbe {
  baseSec: number;
  srcReady: boolean;
  serverDurSec: number;
  /** The master as the server answered it, for the engine not to ask again. */
  master: ReadMaster | null;
  failure: StreamFailure | null;
  refused: (status: number, resumeAt?: number) => void;
  fail: (failure: StreamFailure) => void;
}

interface Probe extends Omit<ProbeInput, 'restartAt'> {
  renewals: number;
}

const PROBE_FIELDS = [
  'booted',
  'itemId',
  'decision',
  'throughShaka',
  'anchor',
  'audioIndex',
  'openings',
  'renewals',
] as const satisfies readonly (keyof Probe)[];

function useMoved(probe: Probe): boolean {
  const [seen, setSeen] = useState<Probe | null>(null);
  if (seen !== null && PROBE_FIELDS.every((field) => seen[field] === probe[field])) {
    return false;
  }
  setSeen(probe);
  return true;
}

type AnsweredStream = Pick<StreamProbe, 'baseSec' | 'srcReady' | 'serverDurSec' | 'master'> & {
  start: (clock: StreamClock, master: ReadMaster | null) => void;
  startOver: () => void;
};

function useAnsweredStream({ kind }: EngineDecision): AnsweredStream {
  const [baseSec, setBaseSec] = useState(0);
  const [srcReady, setSrcReady] = useState(false);
  const [serverDurSec, setServerDurSec] = useState(0);
  const [master, setMaster] = useState<ReadMaster | null>(null);
  const start = useCallback((clock: StreamClock, read: ReadMaster | null) => {
    setMaster(read);
    setBaseSec(clock.baseSec);
    setServerDurSec((known) => clock.durationSec ?? known);
    setSrcReady(true);
  }, []);
  const startOver = () => {
    setSrcReady(kind === 'direct');
    if (kind === 'direct') {
      setBaseSec(0);
    }
  };
  return { baseSec, srcReady, serverDurSec, master, start, startOver };
}

interface Listener extends Pick<AnsweredStream, 'start'> {
  anchor: number;
  refused: (status: number) => void;
  accepted: () => void;
}

async function openStream(
  urls: Parameters<typeof askStream>[0],
  signal: AbortSignal,
  listener: Listener,
): Promise<void> {
  const { response, read } = await askStream(urls, signal);
  if (!signal.aborted && streamRefusal(response.status)) {
    listener.refused(response.status);
    return;
  }
  const master = await read();
  if (!signal.aborted) {
    listener.accepted();
    listener.start(streamClock(response.headers, listener.anchor), master);
  }
}

/**
 * Asks the server for the anchored master before anything is attached.
 * `-noaccurate_seek` cuts it at the keyframe at or before the anchor, so where
 * its clock starts is the server's answer (`X-Hls-Start`), and a stream it
 * refuses is refused here rather than inside an engine that would retry it
 * forever. A 401 renews the session, and with it the media ticket, once, then
 * asks again from `resumeAt` when the refusal came mid-film.
 */
export function useStreamProbe({ restartAt, ...input }: ProbeInput): StreamProbe {
  const { itemId, decision, throughShaka, anchor, audioIndex, booted, openings } = input;
  const { media } = useWebRuntime().client;
  const { failure, setFailure, renewals, refused, accepted } = useStreamRefusal(restartAt);
  const { start, startOver, ...answered } = useAnsweredStream(decision);

  if (useMoved({ ...input, renewals }) && booted) {
    startOver();
    setFailure(null);
  }

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `renewals` and `openings` are the retry triggers.
  useEffect(() => {
    if (!booted || decision.kind === 'direct') {
      return undefined;
    }
    const asking = new AbortController();
    const { signal } = asking;
    const { aacMaster } = decision;
    const declared = { videoCodecs: decodableVideoCodecs() };
    const urls = {
      master: media.hlsMasterUrl(itemId, aacMaster, anchor, audioIndex, declared),
      beginning: throughShaka
        ? media.hlsBeginningUrl(itemId, aacMaster, anchor, audioIndex, declared)
        : null,
    };
    openStream(urls, signal, { anchor, refused, accepted, start }).catch(
      () => !signal.aborted && start({ baseSec: anchor, durationSec: null }, null),
    );
    return () => asking.abort();
  }, [
    itemId,
    decision,
    throughShaka,
    anchor,
    audioIndex,
    booted,
    openings,
    renewals,
    refused,
    accepted,
    start,
  ]);

  return { ...answered, failure, refused, fail: setFailure };
}
