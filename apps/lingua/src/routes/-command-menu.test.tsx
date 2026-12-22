// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiAnswering, does } from '#site/lib/api.fixture';
import { findMessages, getProjectIndex, type Served } from '#site/lib/loaders.fixture';
import { openPage, PHONE, press, type } from '#site/lib/page-stage.fixture';
import { french, localeViewOf, projectViewOf, sectionOf, siteOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const served: Served = {
  index: [{ id: 'acme/app', languages: [french] }],
  hits: [{ key: 'nav.save', file: 'nav', source: 'Save', text: 'Enregistrer' }],
  project: projectViewOf(),
  locale: localeViewOf({ namespaces: [sectionOf('admin/backup')], drafts: 2 }),
};

async function openMenu(address: string, over: Served = {}, width?: number) {
  const router = await openPage(address, { ...served, ...over }, width);
  await reopen();
  return router;
}

async function reopen() {
  await press(/^Search and commands/);
  await screen.findByLabelText('Search Lingua');
}

async function choose(query: string, row: string) {
  type('Search Lingua', query);
  await screen.findAllByRole('button', { name: row });
  await press(row);
}

function pressCtrlK() {
  act(() => {
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the command menu', () => {
  it('opens and closes on Ctrl+K', async () => {
    await openPage('/setup', served);

    pressCtrlK();
    const opened = screen.queryByLabelText('Search Lingua');
    pressCtrlK();

    expect(opened).not.toBeNull();
    await waitFor(() => expect(screen.queryByLabelText('Search Lingua')).toBeNull());
  });

  it('leads to a project, and to a language of any project', async () => {
    const router = await openMenu('/setup');

    await choose('acme', 'acme/app');
    await waitFor(() => expect(router.state.location.pathname).toBe('/acme/app'));
    await reopen();
    await choose('french', 'French');

    await waitFor(() => expect(router.state.location.pathname).toBe('/acme/app/fr'));
  });

  it('finds the messages of the language on the page, and opens one on its field', async () => {
    const router = await openMenu('/acme/app/fr');

    await choose('enreg', 'Save');

    await waitFor(() => expect(router.state.location.href).toBe('/acme/app/fr/nav#nav.save'));
    expect(findMessages).toHaveBeenLastCalledWith({
      data: { id: 'acme/app', locale: 'fr', query: 'enreg' },
    });
  });

  it('opens a section of the language on the page', async () => {
    const router = await openMenu('/acme/app/fr');

    await choose('backup', 'admin/backup');

    await waitFor(() => expect(router.state.location.pathname).toBe('/acme/app/fr/admin/backup'));
  });

  it('sends the changes of the language on the page', async () => {
    const asked = apiAnswering({ 'POST /api/proposals': does({ kind: 'nothing' }) });
    await openMenu('/acme/app/fr');

    await choose('send', 'Send 2 changes in French');

    await waitFor(() => expect(asked.map(({ call }) => call)).toEqual(['POST /api/proposals']));
  });

  it('starts a language in the project on the page', async () => {
    await openMenu('/acme/app');

    await choose('add a', 'Add a language');

    expect(await screen.findByLabelText('Find a language')).toBeDefined();
  });

  it('opens the pages of Lingua and changes the theme', async () => {
    const router = await openMenu('/setup');

    await choose('mine', 'My contributions');
    await waitFor(() => expect(router.state.location.pathname).toBe('/contributions'));
    await reopen();
    await choose('theme', 'Theme: dark');

    expect(await screen.findByRole('button', { name: 'Theme: Dark' })).toBeDefined();
  });

  it('opens the status page, and the profile of the translator beside this one', async () => {
    const open = vi.fn();
    const router = await openMenu('/');
    vi.stubGlobal('open', open);

    await choose('profile', 'Your GitHub profile');
    await reopen();
    await choose('setup', 'Setup & status');

    await waitFor(() => expect(router.state.location.pathname).toBe('/setup'));
    expect(open).toHaveBeenCalledWith('https://github.com/ada', '_blank', 'noopener,noreferrer');
  });

  it('lets a visitor sign in, and come back', async () => {
    const assign = vi.fn();
    await openMenu('/contributions', { site: siteOf({ viewer: null }) });
    vi.stubGlobal('location', { hash: '', assign });

    await choose('log in', 'Sign in with GitHub');

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/auth/login?to=%2Fcontributions'));
  });

  it('still offers its own rows when the projects and the messages cannot be read', async () => {
    const router = await openPage('/acme/app/fr', served);
    getProjectIndex.mockRejectedValue(new Error('offline'));
    findMessages.mockRejectedValue(new Error('offline'));

    await reopen();
    type('Search Lingua', 'enreg');
    await screen.findByText(/^Nothing matches/);
    await waitFor(() => expect(findMessages).toHaveBeenCalled());
    await choose('setup', 'Setup & status');

    await waitFor(() => expect(router.state.location.pathname).toBe('/setup'));
  });

  it('says so when nothing matches, on a phone too', async () => {
    await openMenu('/setup', {}, PHONE);

    type('Search Lingua', 'zebra');

    expect(await screen.findByText(/^Nothing matches/)).toBeDefined();
  });
});
