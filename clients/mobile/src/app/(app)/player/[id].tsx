import { ItemId, type MediaItem } from '@kromatv/client/media';
import type { Room, RoomId } from '@kromatv/client/together';
import { resumeSeconds, roomPositionMs } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { ThemeProvider } from '@kromatv/ui/kit';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { type ReactElement, type ReactNode, useState } from 'react';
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
import { isUnreachable } from '#mobile/lib/offline/reach';
import { useOpeningPosition } from '#mobile/lib/progress';
import { roomEntry, roomParam } from '#mobile/lib/room-routes';
import { useClient } from '#mobile/lib/session';
import { MOBILE } from '#mobile/lib/theme';
import { OfflineScreen } from '#mobile/player/offline-screen.component';
import { PlayerBody } from '#mobile/player/player-body.component';
import { WaitingPlayer } from '#mobile/player/player-frame.component';
import { PlayerTrouble } from '#mobile/player/player-trouble.component';
import { PlayerInRoom } from '#mobile/player/room/player-in-room.component';
import { useRoomWatched } from '#mobile/player/room/use-room-watched.hook';
import { useUnreachableBeforeStart } from '#mobile/player/unreachable-before-start.hook';
import { nativePlaybackFailure, playbackTrouble } from '#mobile/player/playback-failure';

function PlayerStage({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ThemeProvider theme={MOBILE}>
      <StatusBar style="light" />
      <SafeAreaProvider>{children}</SafeAreaProvider>
    </ThemeProvider>
  );
}

export default function PlayerRoute() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  return id ? (
    <PlayerStage>
      <PlayerIn key={id} id={ItemId.parse(id)} />
    </PlayerStage>
  ) : (
    <Redirect href="/" />
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const t = useT();
  const router = useRouter();
  return (
    <PlayerStage>
      <PlayerTrouble
        {...playbackTrouble(nativePlaybackFailure(error), t)}
        onBack={() => goBack(router)}
        onRetry={retry}
      />
    </PlayerStage>
  );
}

type Router = ReturnType<typeof useRouter>;

function LoadingTitle() {
  const router = useRouter();
  return <WaitingPlayer onBack={() => goBack(router)} />;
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
  if (unreachable || isUnreachable(item.error)) {
    return <OfflineScreen onBack={() => goBack(router)} onRetry={() => void item.refetch()} />;
  }
  if (item.isError) {
    return (
      <PlayerTrouble
        {...playbackTrouble(nativePlaybackFailure(item.error), t)}
        onBack={() => goBack(router)}
        onRetry={() => item.refetch()}
      />
    );
  }
  return item.isPending || progress.isPending ? <LoadingTitle /> : null;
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
  const unreachable = useUnreachableBeforeStart({ item, progress: room });
  useKeepAwake();
  if (!focused) {
    return null;
  }
  if (room.data === null) {
    return <Redirect href={roomEntry(roomId)} />;
  }
  if (room.isSuccess && item.isSuccess) {
    return (
      <PlayerInRoom room={room.data}>
        <RoomPlayer item={item.data} room={room.data} />
      </PlayerInRoom>
    );
  }
  return (
    waitingScreen({ item: room, progress: item, unreachable }, router, t) ??
    waitingScreen({ item, progress: room, unreachable }, router, t)
  );
}

function useTitleToPlay(id: ItemId) {
  const client = useClient();
  const download = useDownloads().stateFor(id);
  const offline = download.status === 'done' ? download.entry : undefined;
  const item = useQuery({ ...client.query.media.item(id), enabled: !offline });
  const progress = useOpeningPosition(id);
  const unreachable = useUnreachableBeforeStart({ item, progress });
  return { title: offline?.item ?? item.data, offline, item, progress, unreachable };
}

function waitingTitle(
  { offline, ...streamed }: ReturnType<typeof useTitleToPlay>,
  router: Router,
  t: Translate,
): ReactElement | null {
  if (!offline) {
    return waitingScreen(streamed, router, t);
  }
  return streamed.progress.isPending ? <LoadingTitle /> : null;
}

function PlayerScreen({ id }: Readonly<{ id: ItemId }>) {
  const { start } = useLocalSearchParams<{ start?: string }>();
  const handedBack = start ? Number(start) : null;
  const t = useT();
  const router = useRouter();
  const focused = useIsFocused();
  const [lastPosition, setLastPosition] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retryPlayback = (position: number) => {
    setLastPosition(position);
    setAttempt((value) => value + 1);
  };
  useKeepAwake();

  const played = useTitleToPlay(id);
  const { title, offline, progress } = played;

  if (!focused) {
    return null;
  }

  const waiting = waitingTitle(played, router, t);
  if (waiting || title === undefined) {
    return waiting;
  }

  return (
    <PlayerBody
      key={`${title.id}:${attempt}`}
      item={title}
      startSec={lastPosition ?? handedBack ?? resumeSeconds(progress.data, title.durationMs)}
      localUri={offline?.fileUri}
      offline={offline}
      onRetry={retryPlayback}
      onPosition={setLastPosition}
    />
  );
}
