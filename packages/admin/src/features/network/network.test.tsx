// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { RULES_VIEW, summaryRowOf } from '#admin/shared/network/network.fixture';
import { NetworkScreen } from '#admin/features/network/network.component';
import type { NetworkTab } from '#admin/features/network/network-tabs';

afterEach(cleanup);

beforeEach(() => {
  windowWidth(1200);
});

const inputHost = createInputTestHost();

function account(permissions: string[]) {
  return User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });
}

const OWNER = account(['settings.manage']);
const KEYBOARD = { entry: { physicalKeyboard: true } };
const SINCE = 1_761_782_400_000;

const QUIET = {
  'GET /admin/network/flows': { flows: [], total: 0 },
  'GET /admin/network/rules': RULES_VIEW,
  'GET /admin/network/networks': { networks: [] },
  'GET /admin/network/summary': {
    since: SINCE,
    totals: { flows: 0, blocked: 0, bytesIn: 0, bytesOut: 0 },
    rows: [],
  },
  'GET /admin/network/inbound': {
    since: SINCE,
    totals: { requests: 0, addresses: 0, bytesIn: 0, bytesOut: 0 },
    rows: [],
  },
  'GET /admin/network/listeners': { listeners: [] },
  'GET /admin/network/middleware': { middleware: [] },
  'GET /modules': [],
};

interface Stage {
  answers?: Readonly<Record<string, unknown>>;
  user?: User;
  tab?: NetworkTab;
  picked?: NetworkTab[];
}

function network({ answers = {}, user = OWNER, tab, picked }: Stage = {}) {
  const heard: string[] = [];
  const client = answeringClient({ ...QUIET, ...answers }, heard);
  const onTab = picked ? (next: NetworkTab) => picked.push(next) : undefined;
  inputHost.render(
    <ConsoleStage client={client} user={user}>
      <KitProvider config={KEYBOARD}>
        <ConfirmHost>
          <NetworkScreen tab={tab} onTab={onTab} />
        </ConfirmHost>
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function press(element: Element) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

function pickTab(name: string) {
  press(screen.getByRole('radio', { name }));
}

describe('the network page', () => {
  it('opens on the connections the server made', async () => {
    network();

    expect(await screen.findByText('No connections yet')).toBeTruthy();
  });

  it('turns away an account that may not change settings', () => {
    network({ user: account([]) });

    expect(screen.getByText('Access denied')).toBeTruthy();
  });

  it.each<[NetworkTab, string]>([
    ['destinations', 'No destinations in this period'],
    ['inbound', 'No client on this period'],
    ['rules', '*.doubleclick.net'],
    ['middleware', 'No module sees a decision yet'],
    ['listeners', 'Nothing is listening yet'],
  ])('shows the %s tab the shell names', async (tab, shown) => {
    network({ tab });

    expect(await screen.findByText(shown)).toBeTruthy();
  });

  it('asks the server for its network settings on the settings tab', async () => {
    const heard = network({ tab: 'settings' });

    await waitFor(() => expect(heard).toContain('GET /admin/settings'));
  });

  it('keeps the tab picked itself when the shell holds none', async () => {
    network();
    await screen.findByText('No connections yet');

    pickTab('Incoming');

    expect(await screen.findByText('No client on this period')).toBeTruthy();
  });

  it('tells the shell the tab picked', async () => {
    const picked: NetworkTab[] = [];
    network({ tab: 'connections', picked });
    await screen.findByText('No connections yet');

    pickTab('Listening');

    expect(picked).toEqual(['listeners']);
  });

  it('asks before leaving rules that are not saved, and stays when told to', async () => {
    network();
    await screen.findByText('No connections yet');
    pickTab('Rules');
    press(await screen.findByRole('button', { name: 'Move rule 1 down' }));

    pickTab('Connections');
    const question = await screen.findByRole('dialog');
    expect(within(question).getByText('Discard your changes?')).toBeTruthy();
    press(within(question).getByRole('button', { name: 'Stay' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('drops unsaved rules once the admin agrees to leave', async () => {
    network();
    await screen.findByText('No connections yet');
    pickTab('Rules');
    press(await screen.findByRole('button', { name: 'Move rule 1 down' }));

    pickTab('Connections');
    const question = await screen.findByRole('dialog');
    press(within(question).getByRole('button', { name: 'Discard' }));

    expect(await screen.findByText('No connections yet')).toBeTruthy();
  });
});

function recorder(reply: unknown = {}) {
  const sent: unknown[] = [];
  const answer = (body: unknown) => {
    sent.push(body);
    return reply;
  };
  return { sent, answer };
}

async function blockTmdb() {
  press(await screen.findByRole('button', { name: 'Actions for api.themoviedb.org' }));
  press(await screen.findByRole('menuitem', { name: 'Block this host' }));
  const question = await screen.findByRole('dialog');
  press(within(question).getByRole('button', { name: 'Block this host' }));
}

describe('the destinations tab', () => {
  const SUMMARY = {
    since: SINCE,
    totals: { flows: 12, blocked: 2, bytesIn: 2048, bytesOut: 512 },
    rows: [summaryRowOf(), summaryRowOf({ host: 'ads.example', verdict: 'blocked', count: 2 })],
  };

  it('totals the connections over the window and lists each host', async () => {
    network({ tab: 'destinations', answers: { 'GET /admin/network/summary': SUMMARY } });

    expect(await screen.findByText('api.themoviedb.org')).toBeTruthy();
    measureEveryBox(document);
    expect(screen.getByText('ads.example')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
  });

  it('writes a rule that blocks a host once the admin agrees', async () => {
    const saving = recorder();
    network({
      tab: 'destinations',
      answers: {
        'GET /admin/network/summary': SUMMARY,
        'PUT /admin/network/rules': saving.answer,
      },
    });

    await blockTmdb();

    await waitFor(() => expect(saving.sent).toHaveLength(1));
    expect(saving.sent[0]).toMatchObject({
      rules: [{ host: 'api.themoviedb.org', action: 'block' }, { id: 'r-1' }, { id: 'r-2' }],
    });
  });

  it('says why the server refused the rule', async () => {
    const refused = Response.json({ error: 'Rules are locked' }, { status: 409 });
    network({
      tab: 'destinations',
      answers: { 'GET /admin/network/summary': SUMMARY, 'PUT /admin/network/rules': refused },
    });

    await blockTmdb();

    expect(await screen.findByText('Rules are locked')).toBeTruthy();
  });

  it('says the summary could not load', async () => {
    const down = Response.json({ error: 'Journal offline' }, { status: 503 });
    network({ tab: 'destinations', answers: { 'GET /admin/network/summary': down } });

    expect(await screen.findByText('This could not be loaded')).toBeTruthy();
    expect(screen.getByText('Journal offline')).toBeTruthy();
  });
});

describe('the listening tab', () => {
  it('lists what listens, where, and who can reach it', async () => {
    network({
      tab: 'listeners',
      answers: {
        'GET /admin/network/listeners': {
          listeners: [
            {
              owner: 'core',
              protocol: 'tcp',
              address: '0.0.0.0',
              port: 4040,
              purpose: 'web',
              exposure: 'network',
            },
            {
              owner: 'core',
              protocol: 'unix',
              address: '/data/run/host.sock',
              purpose: 'modules',
              exposure: 'loopback',
            },
          ],
        },
      },
    });

    expect(await screen.findByText('0.0.0.0:4040')).toBeTruthy();
    const table = within(screen.getByRole('table', { name: 'Listening' }));
    expect(table.getByText('/data/run/host.sock')).toBeTruthy();
    expect(table.getByText('UNIX')).toBeTruthy();
    expect(table.getByText('Network')).toBeTruthy();
    expect(table.getByText('Local')).toBeTruthy();
  });

  it('says the list could not load', async () => {
    const down = Response.json({ error: 'Not now' }, { status: 503 });
    network({ tab: 'listeners', answers: { 'GET /admin/network/listeners': down } });

    expect(await screen.findByText('Not now')).toBeTruthy();
  });
});
