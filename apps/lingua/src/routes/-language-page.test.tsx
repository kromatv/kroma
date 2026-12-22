// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getLocale } from '#site/lib/loaders.fixture';
import { hrefOf, openPage, press, type } from '#site/lib/page-stage.fixture';
import { localeOf, localeViewOf, sectionOf, siteOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const FRENCH = '/acme/app/fr';

const MISSING = sectionOf('admin/backup', {
  progress: { done: 1, total: 4 },
  states: { missing: 3, translated: 1, outdated: 0, unreviewed: 0 },
  drafts: 2,
});

const twoSections = localeViewOf({ namespaces: [sectionOf('nav'), MISSING] });

describe('the page of a language', () => {
  it('says what the language is, how far it has come and what is left', async () => {
    await openPage(FRENCH, { locale: localeViewOf() });

    expect(getLocale).toHaveBeenLastCalledWith({ data: { id: 'acme/app', locale: 'fr' } });
    expect(screen.getByRole('heading', { name: 'French' })).toBeDefined();
    expect(screen.getByText('français · fr · 3 missing')).toBeDefined();
    expect(screen.getByText('1 / 4')).toBeDefined();
    expect(screen.getByText('Beta')).toBeDefined();
  });

  it('says so when nothing is left', async () => {
    const states = { missing: 0, translated: 4, outdated: 0, unreviewed: 0 };

    await openPage(FRENCH, { locale: localeViewOf({ locale: localeOf({ states }) }) });

    expect(screen.getByText('français · fr · All translated')).toBeDefined();
  });

  it('names the browser tab after the language, or its tag when it is unknown', async () => {
    const known = await openPage(FRENCH, { locale: localeViewOf() });
    const unknown = await openPage('/acme/app/xx', {});

    const titles = [known, unknown].map((router) => router.state.matches.at(-1)?.meta);

    expect(titles).toEqual([
      [{ title: 'French · acme/app · Lingua' }],
      [{ title: 'xx · acme/app · Lingua' }],
    ]);
  });

  it('leads back to the languages of the project from one it does not offer', async () => {
    await openPage('/acme/app/xx', {});

    expect(screen.getByText('No such language')).toBeDefined();
    expect(hrefOf('See its languages')).toBe('/acme/app');
  });

  it('asks a visitor to sign in', async () => {
    await openPage(FRENCH, {
      site: siteOf({ viewer: null }),
      locale: localeViewOf({ viewer: null, drafts: 1 }),
    });

    expect(screen.getByText('Sign in with GitHub to edit')).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Send/ })).toBeNull();
  });
});

describe('where a translator goes on', () => {
  it('leads to the first section with work left', async () => {
    await openPage(FRENCH, { locale: twoSections });

    expect(hrefOf('Continue translating')).toBe('/acme/app/fr/admin/backup');
  });

  it('leads nowhere once every section is translated', async () => {
    await openPage(FRENCH, { locale: localeViewOf() });

    expect(screen.queryByRole('link', { name: 'Continue translating' })).toBeNull();
  });

  it('leads nowhere in the source, which nobody translates', async () => {
    const source = localeViewOf({
      locale: localeOf({ isSource: true }),
      namespaces: [MISSING],
    });

    await openPage(FRENCH, { locale: source });

    expect(screen.queryByRole('link', { name: 'Continue translating' })).toBeNull();
    expect(screen.getByText('Source')).toBeDefined();
  });
});

describe('the sections of a language', () => {
  it('lists each with its work left and the edits not sent, and links to it', async () => {
    await openPage(FRENCH, { locale: twoSections });

    expect(screen.getByText('2 sections')).toBeDefined();
    expect(hrefOf('admin/backup')).toBe('/acme/app/fr/admin/backup');
    expect(screen.getByText('2 not sent')).toBeDefined();
    expect(screen.getByText('3 missing')).toBeDefined();
    expect(screen.getByText('All translated')).toBeDefined();
  });

  it('finds a section by a part of its name, whatever the case', async () => {
    await openPage(FRENCH, { locale: twoSections });

    type('Find a section', ' BACK ');

    expect(screen.getByRole('link', { name: 'admin/backup' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'nav' })).toBeNull();
  });

  it('shows every section again after a search that finds none', async () => {
    await openPage(FRENCH, { locale: twoSections });

    type('Find a section', 'zebra');
    const said = screen.queryByText('No section matches');
    await press('Show every section');

    expect(said).not.toBeNull();
    expect(screen.getByRole('link', { name: 'nav' })).toBeDefined();
  });

  it('keeps the sections with missing messages', async () => {
    await openPage(FRENCH, { locale: twoSections });

    await press('Missing');

    expect(screen.queryByRole('link', { name: 'nav' })).toBeNull();
    expect(screen.getByRole('link', { name: 'admin/backup' })).toBeDefined();
  });

  it('says there is nothing to do under a filter whose last section was finished', async () => {
    const router = await openPage(FRENCH, { locale: twoSections });
    await press('Missing');
    getLocale.mockResolvedValue(localeViewOf());

    await router.invalidate();

    expect(await screen.findByText('Nothing to do here')).toBeDefined();
  });
});
