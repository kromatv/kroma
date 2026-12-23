// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aClient, anExternalClient, ONE_ENGINE } from './download-client.fixture';
import { DownloadClientModal } from './download-client-modals.component';
import { back, fill, open, press, settle } from './module-stage.fixture';
import type { DownloadClientView } from './schemas';

const MODULES = 'GET /modules';
const SAVE = 'PUT /download-clients/qb';
const DELETE = 'DELETE /download-clients/qb';

const NAS = anExternalClient();

async function modal(client: DownloadClientView = NAS, answers: Answers = {}) {
  const ended: boolean[] = [];
  const host = await open(<DownloadClientModal />, {
    answers: { [MODULES]: ONE_ENGINE, [SAVE]: NAS, [DELETE]: {}, ...answers },
  });
  act(() => {
    void DownloadClientModal.call({ client }).then((changed) => ended.push(changed));
  });
  await settle();
  const sent = () => host.requests.filter(({ route }) => route !== MODULES);
  return { ended, sent };
}

const field = (name: string) =>
  screen.getByLabelText<HTMLInputElement>(name, { selector: 'input' });

const isHeld = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';

afterEach(cleanup);

describe('the editor of a download client', () => {
  it('opens on the fields its engine asks for', async () => {
    await modal();

    expect(field('dlclients.name').value).toBe('NAS');
    expect(field('field.url').value).toBe('https://nas:8080');
    expect(field('field.password').value).toBe('');
    expect(field('field.category').value).toBe('');
    expect(screen.queryByLabelText('field.username')).toBeNull();
  });

  it('asks for an address and credentials when no engine describes the client', async () => {
    await modal(NAS, { [MODULES]: [] });

    expect(field('field.url').value).toBe('https://nas:8080');
    expect(field('field.username').value).toBe('kroma');
    expect(field('field.password').value).toBe('');
  });

  it('says what the server keeps when it holds a password or a setting', async () => {
    await modal(anExternalClient({ hasPassword: true }));

    expect(screen.getByText('dlclients.secretsKept')).toBeTruthy();
  });

  it('says nothing of secrets the server does not hold', async () => {
    await modal();

    expect(screen.queryByText('dlclients.secretsKept')).toBeNull();
  });

  it('saves what was filled in and answers that it changed', async () => {
    const { ended, sent } = await modal();
    fill('dlclients.name', ' Attic ');
    fill('field.url', ' https://attic:8080 ');
    fill('field.password', 'p');

    await press('common.save');

    expect(sent()).toEqual([
      {
        route: SAVE,
        body: {
          kind: null,
          name: 'Attic',
          url: 'https://attic:8080',
          username: null,
          password: 'p',
          settings: { category: '' },
          folders: { remote: '', local: '' },
          enabled: null,
          priority: null,
        },
      },
    ]);
    expect(ended).toEqual([true]);
  });

  it('opens on the folder mapping the client has, and saves it cleared', async () => {
    const folders = { remote: '/data/downloads', local: '/media/downloads' };
    const { sent } = await modal(anExternalClient({ folders }));
    expect(field('dlclients.remoteFolder').value).toBe('/data/downloads');
    expect(field('dlclients.localFolder').value).toBe('/media/downloads');
    fill('dlclients.remoteFolder', '');
    fill('dlclients.localFolder', '');

    await press('common.save');

    expect(sent()).toEqual([
      { route: SAVE, body: expect.objectContaining({ folders: { remote: '', local: '' } }) },
    ]);
  });

  it('refuses a blank address', async () => {
    await modal();
    expect(isHeld('common.save')).toBe(false);

    fill('field.url', '  ');

    expect(isHeld('common.save')).toBe(true);
  });

  it.each([
    ['cannot reach the client', 'cannot reach the client'],
    ['', 'requests.actionFailed'],
  ])('stays open and says why it was not saved: "%s"', async (reason, shown) => {
    const { ended } = await modal(NAS, { [SAVE]: new Error(reason) });

    await press('common.save');

    expect(screen.getByText(shown)).toBeTruthy();
    expect(ended).toEqual([]);
  });

  it.each(['cancel', 'back'])('sends nothing on %s', async (way) => {
    const { ended, sent } = await modal();

    await (way === 'cancel' ? press('common.cancel') : back());

    expect(ended).toEqual([false]);
    expect(sent()).toEqual([]);
  });
});

describe('deleting a download client', () => {
  it('answers that it changed', async () => {
    const { ended, sent } = await modal();

    await press('dlclients.delete');

    expect(sent().map(({ route }) => route)).toEqual([DELETE]);
    expect(ended).toEqual([true]);
  });

  it('stays open and says why it could not', async () => {
    const { ended } = await modal(NAS, { [DELETE]: new Error('still downloading') });

    await press('dlclients.delete');

    expect(screen.getByText('still downloading')).toBeTruthy();
    expect(ended).toEqual([]);
  });

  it('is not offered for the engine the server runs itself', async () => {
    await modal(aClient());

    expect(screen.queryByLabelText('dlclients.delete')).toBeNull();
  });
});
