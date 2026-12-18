// The player screen: portrait-first expo-video surface + Kroma chrome. Keeps
// the screen awake, resumes from saved progress,
// reports the playback heartbeat, and autoplays the next episode on end.

import { ItemId, type MediaItem } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { useKeepAwake } from 'expo-keep-awake';
import { type ReactElement, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  type ErrorBoundaryProps,
  Redirect,
  useIsFocused,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { goBack, routeParam } from '#mobile/lib/nav';
import { useClient } from '#mobile/lib/session';
import { PlayerBody } from '#mobile/player/player-body.component';
import { PlayerStatusScreen } from '#mobile/player/player-status-screen.component';
import { useUnreachableBeforeStart } from '#mobile/player/unreachable-before-start.hook';
import { nativePlaybackFailure, playbackFailureCopy } from '#mobile/player/playback-failure';

export default function PlayerRoute() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  return id ? (
    <SafeAreaProvider>
      <PlayerScreen key={id} id={ItemId.parse(id)} />
    </SafeAreaProvider>
  ) : (
    <Redirect href="/" />
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const t = useT();
  const router = useRouter();
  const failure = nativePlaybackFailure(error);
  const copy = playbackFailureCopy(failure, t);
  return (
    <SafeAreaProvider>
      <PlayerStatusScreen
        {...copy}
        detail={failure.detail}
        onBack={() => goBack(router)}
        onRetry={retry}
      />
    </SafeAreaProvider>
  );
}

type Router = ReturnType<typeof useRouter>;

function UnkeptTitle() {
  const t = useT();
  const router = useRouter();
  return (
    <PlayerStatusScreen
      title={t('offline.unkeptTitle')}
      message={t('offline.playHint')}
      action={{
        icon: 'download',
        label: t('offline.downloads'),
        onPress: () => router.replace('/downloads'),
      }}
      onBack={() => goBack(router)}
    />
  );
}

interface Waiting {
  item: UseQueryResult<MediaItem>;
  progress: { isPending: boolean };
  unreachable: boolean;
}

function waitingScreen(
  { item, progress, unreachable }: Waiting,
  router: Router,
  t: Translate,
): ReactElement | null {
  if (unreachable) {
    return <UnkeptTitle />;
  }
  if (item.isError) {
    const failure = nativePlaybackFailure(item.error);
    return (
      <PlayerStatusScreen
        {...playbackFailureCopy(failure, t)}
        detail={failure.detail}
        onBack={() => goBack(router)}
        onRetry={() => item.refetch()}
      />
    );
  }
  if (item.isPending || progress.isPending) {
    return (
      <PlayerStatusScreen loading message={t('common.loading')} onBack={() => goBack(router)} />
    );
  }
  return null;
}

function PlayerScreen({ id }: Readonly<{ id: ItemId }>) {
  // `start` (seconds) is set when playback is handed BACK from a TV: the remote
  // knows the exact position, which is better than the last persisted beat.
  const { start } = useLocalSearchParams<{ start?: string }>();
  const handedBack = start ? Number(start) : null;
  const t = useT();
  const client = useClient();
  const router = useRouter();
  const focused = useIsFocused();
  const [lastPosition, setLastPosition] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retryPlayback = (position: number) => {
    setLastPosition(position);
    setAttempt((value) => value + 1);
  };
  useKeepAwake();

  const downloads = useDownloads();
  const dl = downloads.stateFor(id);
  const offline = dl.status === 'done' ? dl.entry : null;

  const item = useQuery({ ...client.query.media.item(id), enabled: !offline });
  const progress = useQuery({
    ...client.query.playback.itemProgress(id),
    staleTime: 0,
    retry: 0,
  });
  const unreachable = useUnreachableBeforeStart({ item, progress });

  if (!focused) {
    return null;
  }

  // A downloaded title plays from its on-device snapshot, network or not.
  if (offline) {
    return (
      <PlayerBody
        key={`${offline.itemId}:${attempt}`}
        item={offline.item}
        startSec={
          lastPosition ?? handedBack ?? resumeSeconds(progress.data, offline.item.durationMs)
        }
        localUri={offline.fileUri}
        offline={offline}
        onRetry={retryPlayback}
        onPosition={setLastPosition}
      />
    );
  }

  const waiting = waitingScreen({ item, progress, unreachable }, router, t);
  if (waiting || item.data === undefined) {
    return waiting;
  }

  return (
    <PlayerBody
      key={`${item.data.id}:${attempt}`}
      item={item.data}
      startSec={lastPosition ?? handedBack ?? resumeSeconds(progress.data, item.data.durationMs)}
      onRetry={retryPlayback}
      onPosition={setLastPosition}
    />
  );
}
