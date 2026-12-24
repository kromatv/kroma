import type { KromaClient } from '@kromatv/client';
import { createAccountStorage, type StoredSession, UserId } from '@kromatv/client/accounts';
import { createInputTestHost, onScreen, wearsRing } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { useEffect, useEffectEvent } from 'react';
import { vi } from 'vitest';
import { AuthProvider } from '#tv/shared/providers/auth';
import { type Connection, ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import { type Demo, DemoProvider } from '#tv/shared/providers/demo';
import {
  TvClientProvider,
  type TvNav,
  TvNavProvider,
  TvOutlet,
  type TvScreens,
  useNav,
} from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';

export const NAS = 'https://nas:4040';

const HEALTH = {
  status: 'ok',
  version: '1.4.2',
  ffprobe: true,
  libraries: 2,
  items: 342,
  shows: 18,
};

const host = createInputTestHost();

export const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

export function remembered(
  name: string,
  user: Partial<StoredSession['user']> = {},
  serverUrl = NAS,
): StoredSession {
  return {
    serverUrl,
    accessToken: `${name}-access`,
    user: {
      id: UserId.parse(`u-${name}`),
      email: '',
      username: name,
      createdAt: '',
      hasPin: false,
      permissions: [],
      ...user,
    },
  };
}

export function hasFocus(name: string | RegExp): boolean {
  const button = screen.getByRole('button', { name });
  return [button, ...button.querySelectorAll('*')].some(wearsRing);
}

function click(name: string | RegExp) {
  host.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name }));
}

export async function press(name: string | RegExp) {
  click(name);
  await settle();
}

export async function type(keys: string) {
  for (const key of keys) {
    click(key);
  }
  await settle();
}

export async function remote(key: string) {
  host.clearPressGuard();
  fireEvent.keyDown(screen.getByRole('main'), { key });
  await settle();
}

export async function holdOk() {
  host.clearPressGuard();
  fireEvent.keyDown(screen.getByRole('main'), { key: 'Enter' });
  await settle(1500);
  fireEvent.keyUp(screen.getByRole('main'), { key: 'Enter' });
  await settle();
}

/** The servers that answer `/api/health`, by origin, each with what it says of
 * itself. Every other address is refused. */
export function answering(servers: Record<string, { name?: string }>) {
  const fetch = vi.fn((url: string) => {
    const said = servers[url.replace(/\/api\/health$/, '')];
    return said
      ? Promise.resolve(Response.json({ ...HEALTH, ...said }))
      : Promise.reject(new TypeError('Failed to fetch'));
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

interface Stage {
  screens: Partial<TvScreens>;
  enter?: (nav: TvNav) => void;
  connection?: Partial<Connection>;
  client?: KromaClient;
  accounts?: readonly StoredSession[];
  signedIn?: StoredSession | null;
  demo?: Demo;
}

function Entrance({ enter }: Readonly<{ enter: (nav: TvNav) => void }>) {
  const nav = useNav();
  const start = useEffectEvent(() => enter(nav));
  useEffect(() => start(), []);
  return null;
}

function seedAccounts({ accounts = [], signedIn }: Stage) {
  const storage = createAccountStorage();
  for (const account of [...accounts].reverse()) {
    storage.saveSession(account);
  }
  storage.clearSession();
  if (signedIn) {
    storage.saveSession(signedIn);
  }
}

interface TelevisionProps {
  stage: Stage;
  connection?: Partial<Connection>;
  setActiveServer: (url: string) => void;
}

function Television({ stage, connection, setActiveServer }: Readonly<TelevisionProps>) {
  const { client = null, enter, signedIn } = stage;
  return (
    <TvNavProvider screens={stubScreens(stage.screens)}>
      <ConnectionProvider value={connectionWith({ client, ...connection })}>
        <AuthProvider
          client={client}
          activeServerUrl={signedIn?.serverUrl ?? null}
          setActiveServer={setActiveServer}
          onSignedInChange={() => undefined}
        >
          <TvClientProvider client={client}>
            {enter ? <Entrance enter={enter} /> : null}
            <DemoProvider value={stage.demo ?? null}>
              <TvOutlet />
            </DemoProvider>
          </TvClientProvider>
        </AuthProvider>
      </ConnectionProvider>
    </TvNavProvider>
  );
}

/** A television on one of the account screens, with the real router and
 * accounts behind it. `connect` changes what the connection says meanwhile. */
export async function openStage(stage: Stage) {
  seedAccounts(stage);
  const setActiveServer = vi.fn();
  const television = (connection?: Partial<Connection>) =>
    onScreen(
      <Television stage={stage} connection={connection} setActiveServer={setActiveServer} />,
      { remote: true },
    );
  const view = host.render(television(stage.connection));
  await settle();
  const connect = async (connection: Partial<Connection>) => {
    view.rerender(television(connection));
    await settle();
  };
  return { connect, setActiveServer };
}
