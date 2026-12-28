import { UserId } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { type RoomLink, RoomMember, Watcher } from '@kromatv/client/together';
import { type DeviceStore, I18nProvider } from '@kromatv/ui';
import { KitProvider, Text } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { type HeardCall } from '@kromatv/core/react';
import { heldRoom, startedSession } from '@kromatv/core/test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { RoomPill } from '#app/features/together/room/room-pill.component';
import { RoomStage } from '#app/features/together/room/room-stage.component';
import {
  type AppPlatform,
  AppPlatformContext,
  type SharePressProps,
} from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';

const inputHost = createInputTestHost();

const BROWSER = { formFactor: 'browser' } as const;

const SERVER = 'http://kroma.test';

/** Someone who may watch with the viewer, as the server lists them. */
export function watcher(userId: string, name: string): Watcher {
  return Watcher.parse({ userId, name, avatarUrl: null });
}

/** Someone in a room, as its frames list them. */
export function member(userId: string, name: string, state = 'watching'): RoomMember {
  return RoomMember.parse({ ...watcher(userId, name), state });
}

/** The viewer of the rooms a test draws. */
export const VIEWER = UserId.parse('u-max');

const ANA = watcher('u-ana', 'Ana');

/** Who is in the room {@link stagedRoom} draws. */
export const STAGED_MEMBERS = [
  member('u-max', 'Max'),
  member('u-ana', 'Ana', 'loading'),
  member('u-ben', 'Ben', 'away'),
];

interface Drawn {
  people?: readonly Watcher[];
  invite?: (roomId: string, userIds: readonly string[]) => Promise<void>;
  openSettings?: () => void;
  link?: () => Promise<RoomLink>;
  share?: (path: string) => void;
  FacePicture?: AppPlatform['FacePicture'];
  deviceStore?: DeviceStore;
}

function listing({ people = [], invite, link }: Drawn) {
  const sent = vi.fn(invite ?? (() => Promise.resolve()));
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json(people))),
  );
  const client = createQueryClient({
    baseUrl: SERVER,
    fetch: (...args) => globalThis.fetch(...args),
  });
  vi.spyOn(client.together, 'invite').mockImplementation(sent);
  if (link) {
    vi.spyOn(client.together, 'link').mockImplementation(link);
  }
  return { client, sent };
}

/** Draws `ui` in English inside a shell's providers, as a browser: a server listing
 *  `people` as the ones who may watch, and `invite` answering the invite call,
 *  by default with nothing, on a device whose settings `openSettings` opens,
 *  whose shell hands a shared page to `share`, given the room's `link`,
 *  whose faces `FacePicture` draws and whose choices `deviceStore` keeps.
 *  Answers the invite spy. */
export function drawn(ui: ReactNode, options: Drawn = {}) {
  const { openSettings, share, FacePicture, deviceStore } = options;
  const { client, sent } = listing(options);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const SharePress = share && (({ children }: SharePressProps) => children(share));
  const platform = testPlatform({ client, openSettings, FacePicture, SharePress });
  inputHost.render(
    <AppPlatformContext value={platform}>
      <QueryClientProvider client={cache}>
        <I18nProvider locale="en">
          <KitProvider config={{ ...BROWSER, deviceStore }}>{ui}</KitProvider>
        </I18nProvider>
      </QueryClientProvider>
    </AppPlatformContext>,
  );
  return sent;
}

/** Press `control` as a pointer would, past the guard a panel arms as it opens. */
export function press(control: HTMLElement) {
  fireEvent.click(control);
}

function pill(): HTMLElement {
  const [first] = screen.getAllByRole('button', { name: /watching|New messages/ });
  if (!first) {
    throw new Error('no room pill');
  }
  return first;
}

interface Staged extends Drawn {
  members?: RoomMember[];
  kids?: boolean;
  call?: HeardCall;
}

/** A started room of `members`, by default Max the viewer, Ana loading and Ben
 *  away, drawn as a player's stage holding its room pill, for `kids` or not,
 *  in `call`. `open` presses the pill; the test stops the session. */
export function stagedRoom({
  members = STAGED_MEMBERS,
  kids = false,
  call,
  ...drawing
}: Staged = {}) {
  const started = startedSession(heldRoom({ members }));
  const sent = drawn(
    <RoomStage session={started.session} call={call} viewer={VIEWER} kids={kids} title="Dune">
      <RoomPill session={started.session} kids={kids} />
      <Text>picture</Text>
    </RoomStage>,
    drawing,
  );
  const open = () => act(() => press(pill()));
  const wrote = (text: string, by: Watcher = ANA) =>
    act(() => {
      started.send({ type: 'together.message', roomId: 'room-1', by, text, atMs: Date.now() });
    });
  return { ...started, sent, pill, open, wrote };
}
