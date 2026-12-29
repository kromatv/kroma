import type { ItemId, MediaItem, ShowId, SubjectId } from '@kromatv/client/media';
import type { QueryClient } from '@kromatv/client/query';
import type { Room } from '@kromatv/client/together';
import type { CallMedia, FacePictureProps, LanDiscoveryBridge } from '@kromatv/core';
import type { BreakpointName, HeldLift } from '@kromatv/ui/kit';
import { type ComponentType, createContext, type ReactNode, useContext } from 'react';
import type { ViewProps, ViewStyle } from 'react-native';

/** A title's own page: a film's or a show's. */
export interface TitleTarget {
  type: 'movie' | 'show';
  id: string;
}

/** Somebody's own page: their titles and who they are. */
export interface PersonTarget {
  name: string;
  tmdbId?: number | null;
}

/** What a shell's `PageGutters` is handed: what to draw given a page-wide row's side padding. */
export interface PageGuttersProps {
  children: (gutters: ViewStyle) => ReactNode;
}

/** The padding a page keeps around its content: above it, and at each side by breakpoint. */
export interface PagePadding {
  top: number;
  side: Readonly<Record<BreakpointName, number>>;
}

/** A film the player opens. */
export interface PlayTarget {
  id: ItemId;
}

/** What a shell's `PlayPress` is handed: what to draw given the press that plays a film. */
export interface PlayPressProps {
  children: (play: (id: ItemId) => void) => ReactNode;
}

/** What a shell's `SharePress` is handed: what to draw given the press that
 *  shares a page of the server by its path. */
export interface SharePressProps {
  children: (share: (path: string) => void) => ReactNode;
}

/** Whether a title is on the viewer's list, and the press that adds it or takes it off. */
export interface ListMark {
  inList: boolean;
  toggle: () => void;
}

/** What a shell's `MyList` is handed: a title, and what to draw given its mark. */
export interface MyListProps {
  id: SubjectId;
  children: (mark: ListMark) => ReactNode;
}

/** What a shell's `PageInFront` is handed: what to draw given whether the page is in front. */
export interface PageInFrontProps {
  children: (inFront: boolean) => ReactNode;
}

/** What a touch answers: how a television's sign-in ended, or a selection moving under a finger. */
export type Feedback = 'granted' | 'refused' | 'selection';

/** The title a tile stands for, as its long press names it: a film or a show
 *  by its own page, or a film or an episode the viewer left part way. */
export type HeldTitle =
  | { kind: 'movie'; id: ItemId; name: string }
  | { kind: 'show'; id: ShowId; name: string }
  | { kind: 'resume'; item: MediaItem };

/** How a tile takes its long press: what the press does, and how long a finger
 *  stays down before it is a long press and no longer a tap. */
export interface TileHold {
  onLongPress: () => void;
  delayLongPress?: number;
}

/** What a shell's `TitleMenu` is handed: the title a tile stands for, what the
 *  system lifts the tile on, the ground of the page by default, and what to draw
 *  given the hold that opens its quick actions, left out where a link already
 *  carries the browser's own menu. */
export interface TitleMenuProps {
  title: HeldTitle;
  lift?: HeldLift;
  children: (hold: TileHold | undefined) => ReactNode;
}

/** What a shell's `EdgeDock` is handed: what to pin to the screen's end edge. */
export interface EdgeDockProps {
  children: ReactNode;
}

/** What only the shell mounting the app knows. `imageUrl` turns a path the
 *  server names an image by into the address to load it from, and gives null
 *  where the shell has no server to reach it on; an address that is already
 *  absolute comes back unchanged.
 *  `client` is the signed-in client, its reads also query options, null
 *  before anyone has signed in.
 *  `lan` is the device's own DNS-SD browser, on a shell that carries one.
 *  `callMedia` is the device's own sound in a room's call, on a shell that
 *  can talk and listen there.
 *  `FacePicture` fills the box it is in with a face in a room's call, on a
 *  shell that can draw one.
 *  `openSettings` opens the page of the app in the device's settings, on a
 *  device that keeps what the app may use there.
 *  `feedback` answers with a touch, where the device can.
 *  `TitleLink` is the element a control hands its host to where the browser
 *  follows links: a real anchor to a title's page, to open in a tab or copy.
 *  `openTitle` opens that page from a press, where there is no anchor to follow.
 *  `PersonLink` and `openPerson` are the same for somebody's own page.
 *  `PageGutters` draws its children told the side padding of a row that runs to
 *  the page's edges: the page's margins on a phone, none where the page pads itself.
 *  `pagePadding` is what the page itself pads its content by, which a hero
 *  running to the page's edges cancels: none where each row pads itself.
 *  `PlayLink` is the element a control hands its host to where the browser
 *  follows links: a real anchor to the player, opening a film.
 *  `PlayPress` draws its children handed the press that plays a film where there
 *  is no anchor to follow: here, or on the television the device drives.
 *  `SharePress` draws its children handed the press that shares a page of the
 *  server, as a link that opens in the app, on a shell that can share one.
 *  `MyList` draws its children told whether a title is on the viewer's list.
 *  `PageInFront` draws its children told whether the page is the one being
 *  looked at: the screen on top, in a window or a tab that is showing.
 *  `EdgeDock` pins its children to the screen's end edge, centred down it,
 *  while the page scrolls under them.
 *  `TitleMenu` draws a tile with the quick actions a long press opens on its
 *  title: the system's own menu where the device has one, nothing more where a
 *  link already carries the browser's.
 *  `openRoom` opens a room the viewer is in or was invited to, joining it
 *  first where they were only invited.
 *  `watchInRoom` opens the player in a room the viewer already watches in. */
export interface AppPlatform {
  imageUrl: (path: string) => string | null;
  client: QueryClient | null;
  lan?: LanDiscoveryBridge;
  callMedia?: CallMedia;
  FacePicture?: ComponentType<FacePictureProps>;
  openSettings?: () => void;
  feedback?: (touch: Feedback) => void;
  TitleLink: ComponentType<TitleTarget & ViewProps>;
  openTitle: (target: TitleTarget) => void;
  PersonLink: ComponentType<PersonTarget & ViewProps>;
  openPerson: (person: PersonTarget) => void;
  PageGutters: ComponentType<PageGuttersProps>;
  pagePadding: PagePadding;
  PlayLink: ComponentType<PlayTarget & ViewProps>;
  PlayPress: ComponentType<PlayPressProps>;
  SharePress?: ComponentType<SharePressProps>;
  MyList: ComponentType<MyListProps>;
  PageInFront: ComponentType<PageInFrontProps>;
  EdgeDock: ComponentType<EdgeDockProps>;
  TitleMenu: ComponentType<TitleMenuProps>;
  openRoom: (room: Room) => void;
  watchInRoom: (room: Room) => void;
}

function unmounted(): never {
  throw new Error('An app screen must be rendered within <AppPlatformContext>');
}

/** Hands the shell's platform to every screen under it. A shell renders one
 *  near its root, with its `AppPlatform` as the value. */
export const AppPlatformContext = createContext<AppPlatform>({
  imageUrl: unmounted,
  get client(): never {
    return unmounted();
  },
  TitleLink: unmounted,
  openTitle: unmounted,
  PersonLink: unmounted,
  openPerson: unmounted,
  PageGutters: unmounted,
  get pagePadding(): never {
    return unmounted();
  },
  PlayLink: unmounted,
  PlayPress: unmounted,
  MyList: unmounted,
  PageInFront: unmounted,
  EdgeDock: unmounted,
  TitleMenu: unmounted,
  openRoom: unmounted,
  watchInRoom: unmounted,
});

/** The shell's platform. Outside an `AppPlatformContext`, asking it for
 *  anything every shell gives throws. */
export function useAppPlatform(): AppPlatform {
  return useContext(AppPlatformContext);
}

/** The shell's signed-in client, for a part drawn only once someone has
 *  signed in. Throws before that. */
export function useSignedInClient(): QueryClient {
  const { client } = useAppPlatform();
  if (!client) {
    throw new Error('This part is drawn only once someone has signed in');
  }
  return client;
}
