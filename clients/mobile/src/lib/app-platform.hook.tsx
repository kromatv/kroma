import type {
  AppPlatform,
  MyListProps,
  PageGuttersProps,
  PageInFrontProps,
  PagePadding,
  PlayPressProps,
  PlayTarget,
  TitleTarget,
} from '@kromatv/app';
import { lanBeacon } from '@kromatv/lan-beacon';
import * as Haptics from 'expo-haptics';
import { useIsFocused, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View, type ViewProps } from 'react-native';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { titleRoute } from '#mobile/lib/home-sections';
import { useGutters } from '#mobile/lib/layout';
import { useMyList } from '#mobile/lib/my-list.hook';
import { usePlay } from '#mobile/lib/play.hook';
import { useSession } from '#mobile/lib/session';

const lan = lanBeacon ?? undefined;

function feedback(result: 'granted' | 'refused'): void {
  void Haptics.notificationAsync(
    result === 'granted'
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Warning,
  );
}

const PADDED_BY_EACH_ROW: PagePadding = { top: 0, side: { base: 0, md: 0, lg: 0, tv: 0 } };

function TitleHost(props: TitleTarget & ViewProps) {
  return <View {...props} />;
}

function PlayHost(props: PlayTarget & ViewProps) {
  return <View {...props} />;
}

function PageGutters({ children }: Readonly<PageGuttersProps>) {
  return children(useGutters().style);
}

function PlayPress({ children }: Readonly<PlayPressProps>) {
  const { play } = usePlay();
  return children((id) => {
    void play(id);
  });
}

function MyList({ id, children }: Readonly<MyListProps>) {
  return children(useMyList(id));
}

function PageInFront({ children }: Readonly<PageInFrontProps>) {
  return children(useIsFocused());
}

/** The phone's answers to what the app's shared screens ask of a shell. An
 *  image resolves against the server the session is on, which on the sign-in
 *  gate is the one being signed into. A title opens its screen from a press,
 *  and a row running to the page's edges keeps the page's gutters, the page
 *  padding nothing itself. A film plays
 *  here or on the television the phone drives, and a page is in front while its
 *  screen is the focused one. */
export function useMobileAppPlatform(): AppPlatform {
  const { serverUrl, client } = useSession();
  const clientFor = useClientCache();
  const router = useRouter();
  return useMemo(
    () => ({
      imageUrl: (path) => (serverUrl ? clientFor(serverUrl).media.artwork.resolve(path) : null),
      client,
      lan,
      feedback,
      TitleLink: TitleHost,
      openTitle: (target) => router.push(titleRoute(target)),
      PageGutters,
      pagePadding: PADDED_BY_EACH_ROW,
      PlayLink: PlayHost,
      PlayPress,
      MyList,
      PageInFront,
    }),
    [serverUrl, clientFor, client, router],
  );
}
