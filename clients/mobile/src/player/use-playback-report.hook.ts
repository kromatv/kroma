import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf, langCode } from '@kromatv/core';
import { useState } from 'react';
import { useClient } from '#mobile/lib/session';
import type { Engine } from './engine';
import type { HeartbeatSnapshot } from './heartbeat';
import { useHeartbeat } from './use-heartbeat.hook';
import type { Playback } from './use-playback.hook';
import type { Subtitles } from './use-subtitles.hook';

function audioLang(engine: Engine, item: MediaItem): string | undefined {
  const language = engine.offline
    ? engine.localAudio[engine.audioIndex]?.language
    : audioTracksOf(item).find(({ index }) => index === engine.audioIndex)?.language;
  return language || undefined;
}

function subtitleLang({ active, tracks }: Subtitles): string | undefined {
  return active === null
    ? undefined
    : langCode(tracks.find(({ index }) => index === active)?.language);
}

/** Tells the server how the title plays, and answers with what an admin said
 * when they stopped it: `''` for nothing in particular, null while it plays. */
export function usePlaybackReport(item: MediaItem, { engine, subs }: Playback): string | null {
  const client = useClient();
  const [stopped, setStopped] = useState<string | null>(null);
  const snapshot = (): HeartbeatSnapshot => ({
    positionSec: engine.cur,
    durationSec: engine.dur,
    playing: engine.playing,
    waiting: engine.waiting,
    mode: engine.mode,
    aac: engine.mode === 'master' && engine.filter !== 'off',
    audioLang: audioLang(engine, item),
    subtitleLang: subtitleLang(subs),
  });
  const onTerminated = (message: string) => {
    engine.shutdown();
    setStopped(message.trim());
  };
  useHeartbeat({ client, item, snapshot, onTerminated });
  return stopped;
}
