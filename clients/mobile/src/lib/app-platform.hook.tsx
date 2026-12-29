import type {
  AppPlatform,
  EdgeDockProps,
  Feedback,
  MyListProps,
  PageGuttersProps,
  PageInFrontProps,
  PagePadding,
  PersonTarget,
  PlayPressProps,
  PlayTarget,
  SharePressProps,
  TitleTarget,
} from '@kromatv/app';
import { lanBeacon } from '@kromatv/lan-beacon';
import { callOnDemand, FacePicture } from '@kromatv/room-call/native';
import { Box, styles } from '@kromatv/ui/kit';
import * as Haptics from 'expo-haptics';
import { useIsFocused, useRouter } from 'expo-router';
import { Linking, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { TitleMenu } from '#mobile/components/title-menu/title-menu.component';
import { useBrandFilm } from '#mobile/lib/brand-film';
import { titleRoute } from '#mobile/lib/home-sections';
import { useGutters } from '#mobile/lib/layout';
import { useMyList } from '#mobile/lib/my-list.hook';
import { usePlay } from '#mobile/lib/play.hook';
import { playerInRoom } from '#mobile/lib/room-routes';
import { useSession } from '#mobile/lib/session';
import { useSharePage } from '#mobile/lib/share-page.hook';

const lan = lanBeacon ?? undefined;

const TOUCH: Readonly<Record<Feedback, () => Promise<void>>> = {
  granted: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  refused: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  selection: () => Haptics.selectionAsync(),
};

function feedback(touch: Feedback): void {
  void TOUCH[touch]();
}

const s = styles({
  dock: { absolute: true, end: 6, justify: 'center', align: 'flex-end' },
});

const PADDED_BY_EACH_ROW: PagePadding = { top: 0, side: { base: 0, md: 0, lg: 0, tv: 0 } };

function TitleHost(props: TitleTarget & ViewProps) {
  return <View {...props} />;
}

function PlayHost(props: PlayTarget & ViewProps) {
  return <View {...props} />;
}

function PersonHost(props: PersonTarget & ViewProps) {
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

function SharePress({ children }: Readonly<SharePressProps>) {
  return children(useSharePage());
}

function MyList({ id, children }: Readonly<MyListProps>) {
  return children(useMyList(id));
}

function PageInFront({ children }: Readonly<PageInFrontProps>) {
  const { isOver } = useBrandFilm();
  return children(useIsFocused() && isOver);
}

function EdgeDock({ children }: Readonly<EdgeDockProps>) {
  const insets = useSafeAreaInsets();

  return (
    <Box
      pointerEvents="box-none"
      style={[s.dock, { top: insets.top, bottom: Math.max(insets.bottom, 12) }]}
    >
      {children}
    </Box>
  );
}

function openSettings(): void {
  void Linking.openSettings().catch(() => undefined);
}

/** The phone's answers to what the app's shared screens ask of a shell. An
 *  image resolves against the server the session is on, which on the sign-in
 *  gate is the one being signed into. A title opens its screen from a press,
 *  and a row running to the page's edges keeps the page's gutters, the page
 *  padding nothing itself. A film plays
 *  here or on the television the phone drives, and a page is in front while its
 *  screen is the focused one. A held tile opens its title's quick actions.
 *  A room opens the player on its title, handed the room it plays in, where
 *  the phone talks, listens and shows faces through its own WebRTC module. */
export function useMobileAppPlatform(): AppPlatform {
  const { serverUrl, client } = useSession();
  const clientFor = useClientCache();
  const router = useRouter();
  return {
    imageUrl: (path) => (serverUrl ? clientFor(serverUrl).media.artwork.resolve(path) : null),
    client,
    lan,
    callMedia: callOnDemand,
    FacePicture,
    openSettings,
    feedback,
    TitleLink: TitleHost,
    openTitle: (target) => router.push(titleRoute(target)),
    PersonLink: PersonHost,
    openPerson: ({ name }) => router.push(`/person/${encodeURIComponent(name)}`),
    PageGutters,
    pagePadding: PADDED_BY_EACH_ROW,
    PlayLink: PlayHost,
    PlayPress,
    SharePress,
    MyList,
    PageInFront,
    EdgeDock,
    TitleMenu,
    openRoom: (room) => router.push(playerInRoom(room)),
    watchInRoom: (room) => router.push(playerInRoom(room)),
  };
}
