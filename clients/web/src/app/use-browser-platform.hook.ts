import type { AppPlatform, PageGuttersProps, PagePadding } from '@kromatv/app';
import { browserCallMedia, FacePicture } from '@kromatv/room-call/browser';
import { useRouter } from '@tanstack/react-router';
import type { ViewStyle } from 'react-native';
import { imageUrl } from '#web/shared/lib/connection/api';
import { TabInFront } from '#web/shared/lib/device/tab-in-front.component';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { MyListMark } from '#web/shared/lib/providers/mylist';
import { openPerson, PersonLink } from '#web/shared/ui/navigation/person-link.component';
import { PlayLink, PlayPress } from '#web/shared/ui/navigation/play-link.component';
import { openRoom, watchInRoom } from '#web/shared/ui/navigation/room-navigation';
import { SharePress } from '#web/shared/ui/navigation/share-press.component';
import {
  BrowserTitleMenu,
  openTitle,
  TitleLink,
} from '#web/shared/ui/navigation/title-link.component';
import { EdgeDock } from '#web/shared/ui/page/edge-dock.component';
import { PAGE_GUTTER, PAGE_TOP } from '#web/shared/ui/page/page';

const PADDED_BY_THE_PAGE: ViewStyle = {};

const PAGE_PADDING: PagePadding = { top: PAGE_TOP, side: PAGE_GUTTER };

function PaddedPage({ children }: Readonly<PageGuttersProps>) {
  return children(PADDED_BY_THE_PAGE);
}

/** What the shared app's screens ask of the browser they run in: its server,
 * its links, its player and the padding of its pages. */
export function useBrowserPlatform(client: WebRuntime['client']): AppPlatform {
  const router = useRouter();
  return {
    imageUrl,
    client,
    callMedia: browserCallMedia(),
    FacePicture,
    TitleLink,
    openTitle: (target) => openTitle(router, target),
    PersonLink,
    openPerson: (person) => openPerson(router, person),
    PageGutters: PaddedPage,
    pagePadding: PAGE_PADDING,
    PlayLink,
    PlayPress,
    SharePress,
    MyList: MyListMark,
    PageInFront: TabInFront,
    EdgeDock,
    TitleMenu: BrowserTitleMenu,
    openRoom: (room) => openRoom(router, room),
    watchInRoom: (room) => watchInRoom(router, room),
  };
}
