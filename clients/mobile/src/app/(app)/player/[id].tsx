// The player screen: portrait-first expo-video surface + Kroma chrome. Keeps
// the screen awake, resumes from saved progress,
// reports the playback heartbeat, and autoplays the next episode on end.

import { ItemId, type MediaItem } from '@kromatv/client/media';
import type { Room, RoomId } from '@kromatv/client/together';
import { resumeSeconds, roomPositionMs } from '@kromatv/core';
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
import { roomEntry, roomParam } from '#mobile/lib/room-routes';
import { useClient } from '#mobile/lib/session';
import { PlayerBody } from '#mobile/player/player-body.component';
import { PlayerStatusScreen } from '#mobile/player/player-status-screen.component';
import { PlayerInRoom } from '#mobile/player/room/player-in-room.component';
import { useRoomWatched } from '#mobile/player/room/use-room-watched.hook';
import { useUnreachableBeforeStart } from '#mobile/player/unreachable-before-start.hook';
import { nativePlaybackFailure, playbackFailureCopy } from '#mobile/player/playback-failure';

export default function PlayerRoute() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  return id ? (
    <SafeAreaProvider>
      <PlayerIn key={id} id={ItemId.parse(id)} />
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
  item: UseQueryResult;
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

function PlayerIn({ id }: Readonly<{ id: ItemId }>) {
  const roomId = roomParam(useLocalSearchParams<{ room?: string }>().room);
  return roomId ? (
    <RoomPlayerScreen key={roomId} id={id} roomId={roomId} />
  ) : (
    <PlayerScreen id={id} />
  );
}

function RoomPlayer({ item, room }: Readonly<{ item: MediaItem; room: Room }>) {
  const [startSec, setStartSec] = useState(() => roomPositionMs(room, Date.now()) / 1000);
  const [attempt, setAttempt] = useState(0);
  return (
    <PlayerBody
      key={attempt}
      item={item}
      startSec={startSec}
      onRetry={(positionSec) => {
        setStartSec(positionSec);
        setAttempt((value) => value + 1);
      }}
      onPosition={setStartSec}
    />
  );
}

function RoomPlayerScreen({ id, roomId }: Readonly<{ id: ItemId; roomId: RoomId }>) {
  const t = useT();
  const client = useClient();
  const router = useRouter();
  const focused = useIsFocused();
  const room = useRoomWatched(roomId, id);
  const item = useQuery(client.query.media.item(id));
  useKeepAwake();
  if (!focused) {
    return null;
  }
  if (room.data === null) {
    return <Redirect href={roomEntry(roomId)} />;
  }
  const waiting =
    waitingScreen({ item: room, progress: item, unreachable: false }, router, t) ??
    waitingScreen({ item, progress: room, unreachable: false }, router, t);
  if (waiting || room.data === undefined || item.data === undefined) {
    return waiting;
  }
  return (
    <PlayerInRoom room={room.data}>
      <RoomPlayer item={item.data} room={room.data} />
    </PlayerInRoom>
  );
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
