import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { createInputTestHost, layout, onScreen, wearsRing } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { vi } from 'vitest';
import { type Connection, ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import {
  TvClientProvider,
  type TvNav,
  TvNavProvider,
  TvOutlet,
  type TvScreens,
  useNav,
} from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';

type FakeApi = Parameters<typeof fakeClient>[0];

const host = createInputTestHost();

const ARTWORK = {
  backdropFor: () => null,
  posterFor: (item: { id: string }) => `poster:${item.id}`,
  showPosterFor: (item: { id: string }) => `poster:${item.id}`,
  themeFor: () => null,
  resolve: (url: string | null | undefined) => url ?? null,
};

const answered = () => act(() => Promise.resolve());

/** A client that answers what every title page asks for with nothing, and
 * `api` in place of it where a test says so. */
export function catalogClient(api: FakeApi = {}): KromaClient {
  return fakeClient({
    ...api,
    media: { artwork: ARTWORK, ...api.media },
    playback: {
      progress: () => Promise.resolve([]),
      upNext: () => Promise.resolve(null),
      ...api.playback,
    },
    trailers: { list: () => Promise.resolve({ playable: false, trailers: [] }), ...api.trailers },
    ui: { actions: () => Promise.resolve({ actions: [] }) },
  });
}

function NavProbe({ onChange }: Readonly<{ onChange: (nav: TvNav) => void }>) {
  const nav = useNav();
  useEffect(() => onChange(nav));
  return null;
}

interface CatalogStage {
  screens: Partial<TvScreens>;
  client?: KromaClient;
  connection?: Partial<Connection>;
}

function Stage({
  screens,
  client = catalogClient(),
  connection,
  onChange,
}: Readonly<CatalogStage & { onChange: (nav: TvNav) => void }>) {
  return (
    <ConnectionProvider value={connectionWith(connection)}>
      <TvClientProvider client={client}>
        <TvNavProvider screens={stubScreens(screens)}>
          <NavProbe onChange={onChange} />
          <TvOutlet />
        </TvNavProvider>
      </TvClientProvider>
    </ConnectionProvider>
  );
}

/** A television under a remote with the real router, on the screen `enter`
 * goes to. */
export async function openCatalog(stage: CatalogStage, enter: (nav: TvNav) => void) {
  let current: TvNav | null = null;
  const onChange = (nav: TvNav) => {
    current = nav;
  };
  const nav = (): TvNav => {
    if (!current) {
      throw new Error('the router has not mounted');
    }
    return current;
  };
  const view = host.render(onScreen(<Stage {...stage} onChange={onChange} />, { remote: true }));
  await go(() => enter(nav()));
  return { nav, go, container: view.container };

  async function go(move: () => void) {
    act(move);
    await answered();
    act(() => measure(view.container));
    await answered();
    host.clearPressGuard();
  }
}

function measure(container: HTMLElement) {
  for (const box of container.querySelectorAll<HTMLElement>('div')) {
    if (typeof Reflect.get(box, '__reactLayoutHandler') === 'function') {
      layout(box, { width: 1920, height: 1080 });
    }
  }
}

const nameOf = (control: HTMLElement) =>
  control.getAttribute('aria-label') ?? control.textContent ?? '';

const holdsRing = (control: HTMLElement) =>
  [control, ...control.querySelectorAll('*')].some(wearsRing);

/** The name of the control the remote is on, or null when it is on none. */
export function focused(): string | null {
  const control = screen.queryAllByRole('button').find(holdsRing);
  return control ? nameOf(control) : null;
}

async function send(type: 'keyDown' | 'keyUp', key: string) {
  fireEvent[type](screen.getByRole('main'), { key });
  await answered();
}

/** Presses one key of the remote. */
export async function remote(key: string) {
  host.clearPressGuard();
  await send('keyDown', key);
}

/** The controls the remote lands on, one for each key pressed in turn. */
export async function walk([key, ...keys]: readonly string[]): Promise<(string | null)[]> {
  if (key === undefined) {
    return [];
  }
  await remote(key);
  const stop = focused();
  return [stop, ...(await walk(keys))];
}

/** Holds OK on the control the remote is on, long enough for its menu. */
export async function holdOk() {
  host.clearPressGuard();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await send('keyDown', 'Enter');
  act(() => {
    vi.advanceTimersByTime(500);
  });
  await send('keyUp', 'Enter');
  vi.useRealTimers();
}

/** Picks a control by its name, as OK on it does. */
export async function pick(name: string | RegExp, role = 'button') {
  host.clearPressGuard();
  fireEvent.click(screen.getByRole(role, { name }));
  await answered();
}
