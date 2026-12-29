import { View, type ViewProps, type ViewStyle } from 'react-native';
import type {
  AppPlatform,
  EdgeDockProps,
  HeldTitle,
  MyListProps,
  PageGuttersProps,
  PageInFrontProps,
  PersonTarget,
  PlayPressProps,
  PlayTarget,
  TitleMenuProps,
  TitleTarget,
} from './app-platform';

function AnchorLink({ type, id, ...host }: TitleTarget & ViewProps) {
  const anchor = { href: `/${type}/${id}` };
  return <View {...host} {...anchor} />;
}

function PlayerLink({ id, ...host }: PlayTarget & ViewProps) {
  const anchor = { href: `/watch/${id}` };
  return <View {...host} {...anchor} />;
}

function PersonAnchor({ name, tmdbId, ...host }: PersonTarget & ViewProps) {
  const anchor = { href: `/person/${tmdbId ?? name}` };
  return <View {...host} {...anchor} />;
}

const NO_GUTTERS: ViewStyle = {};

const NO_PADDING = { top: 0, side: { base: 0, md: 0, lg: 0, tv: 0 } };

function PaddedPage({ children }: PageGuttersProps) {
  return children(NO_GUTTERS);
}

function NoPlayer({ children }: PlayPressProps) {
  return children(() => undefined);
}

function EmptyList({ children }: MyListProps) {
  return children({ inList: false, toggle: () => undefined });
}

function AlwaysInFront({ children }: PageInFrontProps) {
  return children(true);
}

function InPlace({ children }: Readonly<EdgeDockProps>) {
  return <View>{children}</View>;
}

function NoMenu({ children }: Readonly<TitleMenuProps>) {
  return children(undefined);
}

/** A platform whose every member does as little as it can, each replaceable
 *  through `over`. */
export function testPlatform(over: Partial<AppPlatform> = {}): AppPlatform {
  return {
    imageUrl: (path) => path,
    client: null,
    TitleLink: AnchorLink,
    openTitle: () => undefined,
    PersonLink: PersonAnchor,
    openPerson: () => undefined,
    PageGutters: PaddedPage,
    pagePadding: NO_PADDING,
    PlayLink: PlayerLink,
    PlayPress: NoPlayer,
    MyList: EmptyList,
    PageInFront: AlwaysInFront,
    EdgeDock: InPlace,
    TitleMenu: NoMenu,
    openRoom: () => undefined,
    watchInRoom: () => undefined,
    ...over,
  };
}

export function recordingMenus(held: HeldTitle[]): Pick<AppPlatform, 'TitleMenu'> {
  return {
    TitleMenu: ({ title, children }) => {
      held.push(title);
      return children(undefined);
    },
  };
}

export function recordingLifts(lifts: TitleMenuProps['lift'][]): Pick<AppPlatform, 'TitleMenu'> {
  return {
    TitleMenu: ({ lift, children }) => {
      lifts.push(lift);
      return children(undefined);
    },
  };
}
