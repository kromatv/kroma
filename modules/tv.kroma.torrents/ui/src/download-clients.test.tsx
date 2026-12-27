import { AddEngineHost } from '@kromatv/module-sdk';
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aClient, anExternalClient, ONE_ENGINE } from './download-client.fixture';
import { DownloadClientsSection } from './download-clients.component';
import { fill, measure, mount, open, press, pressOn } from './module-stage.fixture';

const LIST = 'GET /download-clients';
const MODULES = 'GET /modules';
const UPDATE = 'PUT /download-clients/qb';
const TEST = 'POST /download-clients/qb/test';

const NAS = anExternalClient();

const UI = (
  <AddEngineHost>
    <DownloadClientsSection />
  </AddEngineHost>
);

async function section(answers: Answers = {}) {
  const host = await open(UI, {
    answers: { [LIST]: { clients: [NAS] }, [MODULES]: ONE_ENGINE, ...answers },
  });
  measure();
  return host;
}

const sent = (host: Awaited<ReturnType<typeof section>>, route: string) =>
  host.requests.filter((request) => request.route === route);

describe('the download clients', () => {
  it('do not pass for none while they load', () => {
    mount(UI);

    expect(screen.getByText('dlclients.sectionTitle')).toBeTruthy();
    expect(screen.queryByText('dlclients.empty')).toBeNull();
  });

  it('say why they could not be read, and are read again', async () => {
    const answers: Record<string, unknown> = {
      [LIST]: new Error('the module is starting'),
      [MODULES]: ONE_ENGINE,
    };
    await open(UI, { answers });
    expect(screen.getByText('the module is starting')).toBeTruthy();
    answers[LIST] = { clients: [NAS] };

    await press('error.retry');
    measure();

    expect(screen.getByText('NAS')).toBeTruthy();
  });

  it('say so when there is none, and offer to add one twice', async () => {
    await section({ [LIST]: { clients: [] } });

    expect(screen.getByText('dlclients.empty')).toBeTruthy();
    expect(screen.getAllByLabelText('dlclients.add')).toHaveLength(2);
  });

  it('offer to add none while no engine takes one', async () => {
    await section({ [LIST]: { clients: [] }, [MODULES]: [] });

    expect(screen.getByText('dlclients.empty')).toBeTruthy();
    expect(screen.queryByLabelText('dlclients.add')).toBeNull();
  });

  it('offer to edit any of them but the one the server runs itself', async () => {
    await section({ [LIST]: { clients: [NAS, aClient({ name: 'Built in' })] } });

    expect(screen.getByText('NAS')).toBeTruthy();
    expect(screen.getByText('Built in')).toBeTruthy();
    expect(screen.getAllByLabelText('dlclients.edit')).toHaveLength(1);
  });
});

describe('switching a download client off', () => {
  it('sends that alone and reads the list again', async () => {
    const host = await section({ [UPDATE]: { ...NAS, enabled: false } });

    await pressOn(screen.getByRole('switch', { name: 'NAS' }));

    expect(sent(host, UPDATE)).toEqual([
      {
        route: UPDATE,
        body: {
          kind: null,
          name: null,
          url: null,
          username: null,
          password: null,
          settings: null,
          folders: null,
          enabled: false,
          priority: null,
        },
      },
    ]);
    expect(sent(host, LIST)).toHaveLength(2);
  });

  it('says why it was refused and reads the list again', async () => {
    const host = await section({ [UPDATE]: new Error('read only') });

    await pressOn(screen.getByRole('switch', { name: 'NAS' }));

    expect(screen.getByText('read only')).toBeTruthy();

    expect(sent(host, LIST)).toHaveLength(2);
    expect(screen.getByRole('switch', { name: 'NAS' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('testing a download client', () => {
  it('shows the version that answered', async () => {
    await section({ [TEST]: { ok: true, version: 'v5.0.4' } });
    expect(screen.getByText('dlclients.notTested')).toBeTruthy();

    await press('dlclients.test');

    expect(screen.getByText('v5.0.4')).toBeTruthy();
  });

  it('shows why the client refused', async () => {
    await section({ [TEST]: { ok: false, error: 'wrong password' } });

    await press('dlclients.test');

    expect(screen.getByText('wrong password')).toBeTruthy();
  });

  it.each([
    ['the module is starting', 'the module is starting'],
    ['', 'dlclients.testFailed'],
  ])('says the test itself failed: "%s"', async (reason, shown) => {
    await section({ [TEST]: new Error(reason) });

    await press('dlclients.test');

    expect(screen.getByText(shown)).toBeTruthy();
  });
});

describe('adding a download client', () => {
  const ADD = 'POST /download-clients';

  it('sends what was filled in, turned on, and reads the list again', async () => {
    const host = await section({ [ADD]: NAS });
    await press('dlclients.add');
    expect(screen.getByRole('dialog', { name: 'dlclients.addTitle' })).toBeTruthy();
    fill('field.name', ' NAS ');
    fill('field.url', ' https://nas:8080 ');
    fill('field.category', 'films');
    fill('dlclients.remoteFolder', '/data');
    fill('dlclients.localFolder', '/media');

    await press('common.save');

    expect(sent(host, ADD).map(({ body }) => body)).toEqual([
      {
        kind: 'qbittorrent',
        name: 'NAS',
        url: 'https://nas:8080',
        username: null,
        password: null,
        settings: { category: 'films' },
        folders: { remote: '/data', local: '/media' },
        enabled: true,
        priority: null,
      },
    ]);
    expect(sent(host, LIST)).toHaveLength(2);
  });

  it('stays open and says why it was not added', async () => {
    const host = await section({ [ADD]: new Error('cannot reach the client') });
    await press('dlclients.add');
    fill('field.name', 'NAS');
    fill('field.url', 'https://nas:8080');

    await press('common.save');

    expect(screen.getByRole('dialog', { name: 'dlclients.addTitle' })).toBeTruthy();
    expect(screen.getByText('cannot reach the client')).toBeTruthy();
    expect(sent(host, LIST)).toHaveLength(1);
  });

  it('asks for the folders alone where the engine describes no field', async () => {
    const [engine] = ONE_ENGINE;
    const contributes = [{ point: 'tv.kroma.torrents/client', id: 'nzb', flow: 'nzb' }];
    await section({ [MODULES]: [{ ...engine, contributes }] });

    await press('dlclients.add');

    expect(screen.getByLabelText('dlclients.remoteFolder')).toBeTruthy();
    expect(screen.queryByLabelText('field.url')).toBeNull();
  });

  it('adds nothing on cancel', async () => {
    const host = await section();
    await press('dlclients.add');

    await press('common.cancel');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent(host, ADD)).toEqual([]);
    expect(sent(host, LIST)).toHaveLength(1);
  });
});

describe('editing a download client from its card', () => {
  it('reads the list again once it is saved', async () => {
    const host = await section({ [UPDATE]: NAS });
    await press('dlclients.edit');

    await press('common.save');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent(host, LIST)).toHaveLength(2);
  });

  it('leaves the list alone on cancel', async () => {
    const host = await section();
    await press('dlclients.edit');

    await press('common.cancel');

    expect(sent(host, LIST)).toHaveLength(1);
  });
});
