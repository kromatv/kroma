// @vitest-environment jsdom
import { SetupAnswer } from '@kromatv/client/setup';
import { StoreCatalog } from '@kromatv/client/modules';
import { clearSession, saveSession, type User } from '@kromatv/client/accounts';
import { windowWidth } from '@kromatv/ui/testing';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openedSockets } from '#web/shared/lib/events/event-socket.fixture';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { OWNER, press, showScreen } from './setup-screen.fixture';
import { laterStep, type SetupStart, type SetupStep } from './setup-steps';
import { Setup } from './setup.component';
import type { ImportMoves } from './step-views';

const WIDE = 1440;

const server = {
  accounts: { config: vi.fn(), invites: vi.fn() },
  admin: { settings: vi.fn(), updateSettings: vi.fn() },
  library: { list: vi.fn() },
  media: { movieCards: vi.fn(), showCards: vi.fn(), splash: vi.fn() },
  setup: { advance: vi.fn(), confirm: vi.fn(), end: vi.fn() },
};
const modules = { fetchStoreCatalog: vi.fn(), installById: vi.fn() };
const onLeave = vi.fn();
const told: string[] = [];

const ANSWER = SetupAnswer.parse({ setup: null });

const CATALOG = StoreCatalog.parse({
  schema: 2,
  serverVersion: '0.1.40',
  registryUrl: 'https://modules.kroma.tv/registry.json',
  registries: [],
  setup: ['tv.kroma.remote'],
  modules: [
    {
      id: 'tv.kroma.remote',
      version: '1.0.0',
      name: 'Remote access',
      description: 'Public HTTPS access',
      library: false,
      dependencies: {},
      optionalDependencies: {},
      contributes: [],
      consumes: [],
      updateAvailable: false,
      compatible: true,
      source: 'Official',
      official: true,
    },
  ],
});

function ImportStep({ onBack, onSkip, onContinue }: Readonly<ImportMoves>) {
  return (
    <>
      <h1>Which server?</h1>
      <button type="button" onClick={onBack}>
        Import back
      </button>
      <button type="button" onClick={onSkip}>
        Import skip
      </button>
      <button type="button" onClick={onContinue}>
        Import continue
      </button>
    </>
  );
}

interface Address {
  step: SetupStep;
  start: SetupStart;
  reached: SetupStep;
}

function Journey({ from }: Readonly<{ from: Address }>) {
  const [address, setAddress] = useState(from);
  return (
    <Setup
      {...address}
      onStep={(step) =>
        setAddress((now) => ({ ...now, step, reached: laterStep(now.reached, step) }))
      }
      onStart={(start) => setAddress((now) => ({ ...now, start }))}
      onLeave={onLeave}
      importStep={ImportStep}
    />
  );
}

function routerFor(from: Address) {
  const root = createRootRoute();
  const setup = createRoute({
    getParentRoute: () => root,
    path: '/setup',
    component: () => <Journey from={from} />,
  });
  const login = createRoute({
    getParentRoute: () => root,
    path: '/login',
    component: () => <h1>Sign in</h1>,
  });
  return createRouter({
    routeTree: root.addChildren([setup, login]),
    history: createMemoryHistory({ initialEntries: ['/setup'] }),
  });
}

interface Visit extends Partial<Address> {
  user?: User | null;
  ready?: boolean;
}

async function visit({ user = OWNER, ready = true, step = 'language', ...rest }: Visit = {}) {
  if (user) {
    saveSession({ accessToken: 'owner-access', user });
  }
  const router = routerFor({ start: 'fresh', reached: step, step, ...rest });
  await router.load();
  await showScreen(<RouterProvider router={router} />, {
    server,
    modules,
    auth: { user, ready },
  });
}

const title = () => screen.getByRole('heading').textContent;

beforeEach(() => {
  vi.resetAllMocks();
  clearSession();
  windowWidth(WIDE);
  told.length = 0;
  openedSockets();
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: () => ({ cancel: () => undefined }),
  });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  server.accounts.config.mockResolvedValue({ hasAccounts: false });
  server.accounts.invites.mockResolvedValue([]);
  server.admin.settings.mockResolvedValue({ view: 'general', groups: [] });
  server.admin.updateSettings.mockResolvedValue(undefined);
  server.library.list.mockResolvedValue({ libraries: [] });
  server.media.movieCards.mockResolvedValue([]);
  server.media.showCards.mockResolvedValue([]);
  server.media.splash.mockResolvedValue([]);
  server.setup.advance.mockImplementation(async ({ step, start }) => {
    told.push(`on ${step}, ${start}`);
    return ANSWER;
  });
  server.setup.confirm.mockImplementation(async (step) => {
    told.push(`answered ${step}`);
    return ANSWER;
  });
  server.setup.end.mockImplementation(async () => {
    told.push('left');
    return ANSWER;
  });
  modules.fetchStoreCatalog.mockResolvedValue(CATALOG);
  modules.installById.mockImplementation(async (id) => {
    told.push(`install ${id}`);
  });
});

afterEach(() => {
  cleanup();
  windowWidth(0);
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.unstubAllGlobals();
});

describe('who the setup opens for', () => {
  it.each([
    {
      waiting: 'the session is read',
      ready: false,
      config: Promise.resolve({ hasAccounts: false }),
    },
    { waiting: 'the server says who owns it', ready: true, config: pendingAnswer().promise },
  ])('is nobody until $waiting', async ({ ready, config }) => {
    server.accounts.config.mockReturnValue(config);

    await visit({ user: null, ready });

    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('main')).toBeNull();
  });

  it('is a visitor of a server nobody owns yet', async () => {
    await visit({ user: null });

    expect(title()).toBe('Hello.');
  });

  it('is not a visitor of a server somebody owns, who signs in instead', async () => {
    server.accounts.config.mockResolvedValue({ hasAccounts: true });

    await visit({ user: null });

    expect(title()).toBe('Sign in');
  });

  it('is the owner, on the step the address names', async () => {
    server.accounts.config.mockResolvedValue({ hasAccounts: true });

    await visit({ step: 'people' });

    expect(title()).toBe('Who else watches here?');
  });

  it('is a visitor only up to the owner account, wherever the address leads', async () => {
    await visit({ user: null, step: 'privacy' });

    expect(title()).toBe('Hello.');
    expect(screen.queryByRole('button', { name: 'Finish later' })).toBeNull();
  });
});

describe('a visitor on their way to the owner account', () => {
  it('goes from the language to the start to the account, and tells the server nothing', async () => {
    await visit({ user: null });

    await press('Continue');
    expect(title()).toBe('How do you want to start?');

    await press('Continue');
    expect(title()).toBe('Create your account');

    await press('Back');
    expect(title()).toBe('How do you want to start?');
    expect(told).toEqual([]);
  });
});

describe('an owner going through the setup', () => {
  it('keeps the start they choose, which adds the import to their steps', async () => {
    await visit({ step: 'start' });

    await press('Bring my Plex or Jellyfin server', 'radio');
    expect(told).toEqual(['on start, bring']);

    await press('Continue');
    await press('Continue');

    expect(title()).toBe('Which server?');
    expect(told).toEqual(['on start, bring', 'on owner, bring', 'on import, bring']);
  });

  it.each([
    { name: 'Import back', to: 'Your account is ready' },
    { name: 'Import skip', to: 'Where is your media?' },
    { name: 'Import continue', to: 'Where is your media?' },
  ])('moves from the import with "$name"', async ({ name, to }) => {
    await visit({ step: 'import', start: 'bring' });

    await press(name);

    expect(title()).toBe(to);
  });

  it('goes to any step they have been to, and to none after it', async () => {
    await visit({ step: 'language', reached: 'media' });

    await press(/Media/, 'tab');
    expect(title()).toBe('Where is your media?');

    await press(/Privacy/, 'tab');
    expect(title()).toBe('Where is your media?');
    expect(told).toEqual(['on media, fresh']);
  });

  it.each<{ step: SetupStep; from: string; to: string }>([
    { step: 'media', from: 'Skip this step', to: 'What else should this server do?' },
    { step: 'modules', from: 'Continue', to: 'Who else watches here?' },
    { step: 'people', from: 'Continue', to: 'Backups' },
    { step: 'privacy', from: 'Finish', to: 'You are all set' },
    { step: 'media', from: 'Back', to: 'Your account is ready' },
    { step: 'modules', from: 'Back', to: 'Where is your media?' },
    { step: 'people', from: 'Back', to: 'What else should this server do?' },
    { step: 'backups', from: 'Back', to: 'Who else watches here?' },
    { step: 'privacy', from: 'Back', to: 'Backups' },
  ])('goes from the $step step with "$from" to "$to"', async ({ step, from, to }) => {
    await visit({ step });

    await press(from);

    expect(title()).toBe(to);
  });
});

describe('what the server is told', () => {
  it('counts leaving the modules step with nothing picked as its answer', async () => {
    await visit({ step: 'modules' });

    await press('Continue');

    expect(told).toEqual(['answered modules', 'on people, fresh']);
  });

  it('waits for the install of what was picked, which starts at the last screen', async () => {
    await visit({ step: 'modules', reached: 'privacy' });
    await press(/Remote access/, 'checkbox');
    await press('Continue');
    expect(told).toEqual(['on people, fresh']);
    await press(/Privacy/, 'tab');

    await press('Finish');

    expect(title()).toBe('You are all set');
    expect(told).toEqual([
      'on people, fresh',
      'on privacy, fresh',
      'install tv.kroma.remote',
      'answered privacy',
      'on done, fresh',
    ]);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('is that the setup ended, before the library opens', async () => {
    const ended = pendingAnswer<typeof ANSWER>();
    server.setup.end.mockReturnValue(ended.promise);
    await visit({ step: 'done' });

    await press('Open my library');
    expect(server.setup.end).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();

    ended.answer(ANSWER);
    await vi.waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
  });

  it('is what the owner picked, when they finish later', async () => {
    await visit({ step: 'modules' });
    await press(/Remote access/, 'checkbox');

    await press('Finish later');

    expect(told).toEqual(['install tv.kroma.remote', 'left']);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
