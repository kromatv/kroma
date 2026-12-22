// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiAnswering, does, refuses, drops } from '#site/lib/api.fixture';
import { getProject } from '#site/lib/loaders.fixture';
import { hrefOf, openPage, press, type } from '#site/lib/page-stage.fixture';
import { localeOf, projectOf, projectViewOf, siteOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const APP = '/acme/app';

const english = localeOf({
  language: { tag: 'en', name: 'English', nativeName: 'English' },
  isSource: true,
});

const repository = (sync: object) => ({
  id: 'acme/app',
  branch: 'main',
  checkedAt: null,
  configError: null,
  sync,
});

describe('the page of a project', () => {
  it('says what it is translated from, into how many languages, and the branch', async () => {
    await openPage(APP, { project: projectViewOf() });

    expect(getProject).toHaveBeenLastCalledWith({ data: { id: 'acme/app' } });
    expect(screen.getByText('Translated from English · 1 language · branch main')).toBeDefined();
    expect(hrefOf('Repository')).toBe('https://github.com/acme/app');
  });

  it('lists the source first, then each language with what is left', async () => {
    await openPage(APP, { project: projectViewOf({ locales: [localeOf(), english] }) });

    const rows = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/acme/app/'));

    expect(rows).toEqual(['/acme/app/en', '/acme/app/fr']);
    expect(screen.getByText('English · en · The text every language translates')).toBeDefined();
    expect(screen.getByText('français · fr · 3 missing')).toBeDefined();
  });

  it('marks a language the viewer started', async () => {
    await openPage(APP, { project: projectViewOf({ locales: [localeOf({ started: true })] }) });

    expect(screen.getByText('Started by you')).toBeDefined();
  });

  it('says so when the project lists no language', async () => {
    await openPage(APP, {
      project: projectViewOf({ locales: [], project: projectOf({ source: null }) }),
    });

    expect(screen.getByText('No language to translate')).toBeDefined();
    expect(screen.getByText('No source language set · 0 languages · branch main')).toBeDefined();
  });

  it('says why its lingua.json could not be read, and starts no language in it', async () => {
    await openPage(APP, {
      project: projectViewOf({ project: projectOf({ error: 'projects is missing' }) }),
    });

    expect(screen.getByText('lingua.json could not be read')).toBeDefined();
    expect(screen.getByText('projects is missing')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add a language' })).toBeNull();
  });

  it('leads home from a repository Lingua does not translate', async () => {
    await openPage('/acme/other', {});

    expect(screen.getByText('No such project')).toBeDefined();
    expect(hrefOf('See all projects')).toBe('/');
  });

  it('offers a visitor no way to change it', async () => {
    await openPage(APP, {
      site: siteOf({ viewer: null }),
      project: projectViewOf({ viewer: null }),
    });

    expect(screen.queryByRole('button', { name: 'Add a language' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sync now' })).toBeNull();
  });
});

async function openDialog() {
  const router = await openPage(APP, { project: projectViewOf() });
  await press('Add a language');
  return router;
}

describe('adding a language', () => {
  it('starts the language picked, and opens its page', async () => {
    const asked = apiAnswering({
      'POST /api/locales': does({ locale: 'de', name: 'German' }),
    });
    const router = await openDialog();

    type('Find a language', 'german');
    await press('German, de');

    await waitFor(() => expect(router.state.location.pathname).toBe('/acme/app/de'));
    expect(asked).toEqual([
      { call: 'POST /api/locales', body: { project: 'acme/app', locale: 'de' } },
    ]);
    expect(await screen.findByText('German started')).toBeDefined();
  });

  it('leaves out the languages the project has', async () => {
    await openDialog();

    type('Find a language', 'french');

    expect(screen.queryByRole('button', { name: 'French, fr' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Canadian French, fr-CA' })).toBeDefined();
  });

  it('says how to type one the list does not have', async () => {
    await openDialog();

    type('Find a language', ' klingonese ');

    expect(
      screen.getByText('No language matches “klingonese”. Type a tag, like de or pt-BR.'),
    ).toBeDefined();
  });

  const REFUSED = [
    {
      when: 'the server says why',
      answer: refuses(409, 'You hold eight started languages'),
      said: 'You hold eight started languages',
    },
    {
      when: 'the connection drops',
      answer: drops,
      said: 'The language could not be started. Try again.',
    },
  ];

  it.each(REFUSED)('stays open and says why when $when', async ({ answer, said }) => {
    apiAnswering({ 'POST /api/locales': answer });
    await openDialog();

    await press('German, de');

    expect(await screen.findByText('The language did not start')).toBeDefined();
    expect(screen.getByText(said)).toBeDefined();
    expect(screen.getByLabelText('Find a language')).toBeDefined();
  });

  it('waits for the answer before another language can be picked', async () => {
    apiAnswering({ 'POST /api/locales': () => new Promise<Response>(() => undefined) });
    await openDialog();

    await press('German, de');

    const other = screen.getByRole('button', { name: 'Spanish, es' });
    expect(other.getAttribute('aria-disabled')).toBe('true');
  });
});

describe('the sync of a project', () => {
  it('says when the project was last read', async () => {
    const now = Math.floor(Date.now() / 1000);

    await openPage(APP, { project: projectViewOf({ project: projectOf({ syncedAt: now }) }) });

    expect(screen.getByText('Up to date')).toBeDefined();
    expect(screen.getByText(/^Last synced /)).toBeDefined();
  });

  it('says how far a read has come, and starts no other', async () => {
    const sync = { kind: 'reading', progress: { done: 40, total: 90 } } as const;

    await openPage(APP, { project: projectViewOf({ project: projectOf({ sync }) }) });

    expect(screen.getByText('Read 40 of 90 changed files')).toBeDefined();
    expect(screen.getByText('Not read yet')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sync now' })).toBeNull();
  });

  it('says why the last read stopped', async () => {
    const sync = { kind: 'failed', error: 'GitHub answered 502' } as const;

    await openPage(APP, { project: projectViewOf({ project: projectOf({ sync }) }) });

    expect(screen.getByText('The last sync stopped')).toBeDefined();
    expect(screen.getByText('GitHub answered 502')).toBeDefined();
  });

  it('reads the project now, and the page again once it is done', async () => {
    const asked = apiAnswering({ 'POST /api/sync': does(repository({ kind: 'current' })) });
    await openPage(APP, { project: projectViewOf() });
    const loads = getProject.mock.calls.length;

    await press('Sync now');

    await waitFor(() => expect(getProject.mock.calls.length).toBe(loads + 1));
    expect(asked).toEqual([{ call: 'POST /api/sync', body: { project: 'acme/app' } }]);
  });

  it('says why a read started by hand stopped', async () => {
    apiAnswering({ 'POST /api/sync': refuses(401, 'Sign in first') });
    await openPage(APP, { project: projectViewOf() });

    await press('Sync now');

    expect(await screen.findByText('Sign in first')).toBeDefined();
  });
});
