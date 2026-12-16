import type { AppPlatform, PageGuttersProps, TitleTarget } from '@kromatv/app';
import { lanBeacon } from '@kromatv/lan-beacon';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View, type ViewProps } from 'react-native';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { titleRoute } from '#mobile/lib/home-sections';
import { useGutters } from '#mobile/lib/layout';
import { useSession } from '#mobile/lib/session';

const lan = lanBeacon ?? undefined;

function feedback(result: 'granted' | 'refused'): void {
  void Haptics.notificationAsync(
    result === 'granted'
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Warning,
  );
}

function TitleHost(props: TitleTarget & ViewProps) {
  return <View {...props} />;
}

function PageGutters({ children }: Readonly<PageGuttersProps>) {
  return children(useGutters().style);
}

/** The phone's answers to what the app's shared screens ask of a shell. An
 *  image resolves against the server the session is on, which on the sign-in
 *  gate is the one being signed into. A title opens its screen from a press,
 *  and a row running to the page's edges keeps the page's gutters. */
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
    }),
    [serverUrl, clientFor, client, router],
  );
}
