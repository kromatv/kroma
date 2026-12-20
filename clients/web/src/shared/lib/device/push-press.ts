/** What the service worker posts to an open tab when a web push's button is
 *  pressed. The tab answers on the message's port once it has taken it. */
export const PRESS_MESSAGE = 'kroma.notification.press';

const HASH_HEAD = '#press=';

/** The fragment a press rides on into a tab the service worker had to open. */
export function pressHash(id: string, action: string): string {
  return `${HASH_HEAD}${encodeURIComponent(id)}/${encodeURIComponent(action)}`;
}

/** The press a fragment written by {@link pressHash} carries. */
export function pressFromHash(hash: string): { id: string; action: string } | undefined {
  if (!hash.startsWith(HASH_HEAD)) {
    return undefined;
  }
  const [id, action, ...rest] = hash.slice(HASH_HEAD.length).split('/');
  if (!id || !action || rest.length > 0) {
    return undefined;
  }
  try {
    return { id: decodeURIComponent(id), action: decodeURIComponent(action) };
  } catch {
    return undefined;
  }
}

/** A tab of this app, as the service worker reaches it. */
export interface PressTab {
  url: string;
  focus: () => Promise<unknown>;
  navigate: (url: string) => Promise<unknown>;
  postMessage: (message: unknown, transfer: Transferable[]) => void;
}

/** One button of a web push, and the row the push named. */
export interface PushPress {
  button: { id: string; kind?: 'link' | 'api'; href?: string };
  row: { id?: string; link?: string };
}

/** What a press needs from the service worker it runs in. */
export interface PressRoutes {
  origin: string;
  ownTab: () => Promise<PressTab | undefined>;
  handOver: (tab: PressTab, id: string, action: string) => Promise<boolean>;
  openApp: (url: string) => Promise<void>;
}

function onOrigin(target: string, origin: string): URL {
  try {
    const url = new URL(target, origin);
    return url.origin === origin ? url : new URL(origin);
  } catch {
    return new URL(origin);
  }
}

/** Where a press opens the app when no tab takes it: a link button's own
 *  destination, else the row's, never off this origin, carrying the press when
 *  the push named its row. */
export function pressOpening({ button, row }: PushPress, origin: string): string {
  const url = onOrigin((button.kind === 'link' ? button.href : row.link) ?? '/', origin);
  if (row.id) {
    url.hash = pressHash(row.id, button.id);
  }
  return url.href;
}

/** A web push's button, pressed: handed to an open tab, which holds the
 *  session, and brought forward when it goes somewhere; else the app opens
 *  with the press in its address. */
export async function pressButton(press: PushPress, routes: PressRoutes): Promise<void> {
  const { button, row } = press;
  const tab = row.id ? await routes.ownTab() : undefined;
  if (tab && row.id && (await routes.handOver(tab, row.id, button.id))) {
    if (button.kind === 'link') {
      await tab.focus();
    }
    return;
  }
  await routes.openApp(pressOpening(press, routes.origin));
}
