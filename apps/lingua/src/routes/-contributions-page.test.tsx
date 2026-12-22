// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiAnswering, does } from '#site/lib/api.fixture';
import { getContributions } from '#site/lib/loaders.fixture';
import { hrefOf, openPage, press } from '#site/lib/page-stage.fixture';
import { ada, contributionOf, siteOf } from '#site/lib/views.fixture';
import type { Contribution } from '#site/lib/views';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const PULL = { number: 12, url: 'https://github.com/acme/app/pull/12' };

const openMine = (...contributions: Contribution[]) =>
  openPage('/contributions', { contributions: { viewer: ada, contributions } });

describe('the contributions of a translator', () => {
  it('lists the files with edits not sent, each a link to its section', async () => {
    await openMine(contributionOf({ drafts: 3, files: [{ file: 'admin/backup', drafts: 3 }] }));

    expect(screen.getByText('French · acme/app')).toBeDefined();
    expect(screen.getByText('3 changes not sent')).toBeDefined();
    expect(screen.getByText('3 not sent')).toBeDefined();
    expect(hrefOf('admin/backup')).toBe('/acme/app/fr/admin/backup');
    expect(hrefOf('Review and send')).toBe('/acme/app/fr');
  });

  it('links the pull request that waits, and only opens the language', async () => {
    await openMine(contributionOf({ proposed: 1, proposal: PULL }));

    expect(screen.getByText('1 change waiting for review')).toBeDefined();
    expect(hrefOf('Pull request #12')).toBe(PULL.url);
    expect(hrefOf('Open')).toBe('/acme/app/fr');
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
  });

  it('says both when some changes are sent and others not', async () => {
    await openMine(contributionOf({ drafts: 1, proposed: 2, proposal: PULL }));

    expect(screen.getByText('1 change not sent · 2 changes waiting for review')).toBeDefined();
  });

  it('says nothing waits in a language with no change left', async () => {
    await openMine(contributionOf({ started: true }));

    expect(screen.getByText('Nothing waiting')).toBeDefined();
  });

  it('throws the edits of one language away, and stays on the page', async () => {
    const asked = apiAnswering({ 'POST /api/discard': does({ discarded: 3, removed: true }) });
    const router = await openMine(contributionOf({ drafts: 3, started: true }));
    getContributions.mockResolvedValue({ viewer: ada, contributions: [] });

    await press('Discard');
    await press('Discard French');

    expect(await screen.findByText('Translate a few messages', { exact: false })).toBeDefined();
    expect(asked).toEqual([
      { call: 'POST /api/discard', body: { project: 'acme/app', locale: 'fr' } },
    ]);
    await waitFor(() => expect(router.state.location.pathname).toBe('/contributions'));
  });

  it('leads to the projects when nothing waits', async () => {
    await openMine();

    expect(screen.getByText('Nothing waiting')).toBeDefined();
    expect(hrefOf('Pick a project')).toBe('/');
  });

  it('asks a visitor to sign in, and brings them back here', async () => {
    await openPage('/contributions', {
      site: siteOf({ viewer: null }),
      contributions: { viewer: null, contributions: [] },
    });

    const ways = screen.getAllByRole('link', { name: 'Sign in with GitHub' });

    expect(screen.getByText('Sign in to see your contributions')).toBeDefined();
    expect(screen.queryByText('Nothing waiting')).toBeNull();
    expect(ways.at(-1)?.getAttribute('href')).toBe('/auth/login?to=%2Fcontributions');
  });
});
