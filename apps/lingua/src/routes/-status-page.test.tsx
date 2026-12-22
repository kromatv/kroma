// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiAnswering, does, drops } from '#site/lib/api.fixture';
import { hrefOf, openPage, press } from '#site/lib/page-stage.fixture';
import { ada } from '#site/lib/views.fixture';
import type { RepositoryStatus, SetupView } from '#site/lib/views';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const repositoryOf = (over: Partial<RepositoryStatus> = {}): RepositoryStatus => ({
  id: 'acme/app',
  branch: 'main',
  checkedAt: null,
  sync: { kind: 'current' },
  configError: null,
  ...over,
});

const openStatus = (over: Partial<SetupView> = {}) =>
  openPage('/setup', {
    setup: {
      viewer: ada,
      origin: 'https://lingua.test',
      signIn: true,
      repositories: [repositoryOf()],
      ...over,
    },
  });

describe('the status of a Lingua', () => {
  it('says it is set up once people can sign in and every repository is read', async () => {
    await openStatus();

    expect(screen.getByText('Lingua is set up')).toBeDefined();
    expect(screen.getByText('People can sign in, and Lingua translates 1 project.')).toBeDefined();
    expect(screen.getAllByText('Done')).toHaveLength(2);
    expect(hrefOf('Go to projects')).toBe('/');
  });

  it('gives the values of the GitHub app to whoever has none', async () => {
    await openStatus({ signIn: false });

    expect(screen.queryByText('Lingua is set up')).toBeNull();
    expect(screen.getByText('Lingua lingua.test')).toBeDefined();
    expect(screen.getByText('https://lingua.test/auth/callback')).toBeDefined();
    expect(hrefOf('New OAuth App')).toBe('https://github.com/settings/applications/new');
  });

  it('cuts the name of the GitHub app at the 34 characters GitHub takes', async () => {
    await openStatus({ signIn: false, origin: 'https://a-very-long-host-name.translate.example' });

    expect(screen.getByText('Lingua a-very-long-host-name.trans')).toBeDefined();
  });

  it('has nothing done while no repository is listed', async () => {
    await openStatus({ repositories: [] });

    expect(screen.queryByText('Lingua is set up')).toBeNull();
    expect(screen.getByText('To do')).toBeDefined();
    expect(screen.getByText('owner/repo, owner/other@branch')).toBeDefined();
  });
});

describe('a repository on the status page', () => {
  it('names the branch it tracks and when it was last checked', async () => {
    const checkedAt = Math.floor(Date.now() / 1000);

    await openStatus({
      repositories: [repositoryOf({ checkedAt }), repositoryOf({ id: 'acme/new', branch: null })],
    });

    expect(screen.getByText(/^Branch main · checked /)).toBeDefined();
    expect(screen.getByText('Default branch · never checked')).toBeDefined();
  });

  it('says how far a read has come, and offers no other', async () => {
    const sync = { kind: 'reading', progress: null } as const;

    await openStatus({ repositories: [repositoryOf({ sync })] });

    expect(screen.getAllByText('Syncing')).toHaveLength(2);
    expect(screen.getByText('Reading the latest changes')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sync now' })).toBeNull();
  });

  it('says why it stopped, and why its lingua.json could not be read', async () => {
    const sync = { kind: 'failed', error: 'GitHub answered 502' } as const;

    await openStatus({
      repositories: [repositoryOf({ sync, configError: 'projects is missing' })],
    });

    expect(screen.getByText('GitHub answered 502')).toBeDefined();
    expect(screen.getByText('projects is missing')).toBeDefined();
  });

  it('shows the news of a read started by hand', async () => {
    const news = repositoryOf({ branch: 'next', sync: { kind: 'waiting' } });
    apiAnswering({ 'POST /api/sync': does(news) });
    await openStatus({ repositories: [repositoryOf({ sync: { kind: 'waiting' } })] });

    await press('Sync now');

    await waitFor(() => expect(screen.getByText('Branch next · never checked')).toBeDefined());
  });

  it('says a read started by hand could not start', async () => {
    apiAnswering({ 'POST /api/sync': drops });
    await openStatus();

    await press('Sync now');

    expect(await screen.findByText('The sync could not start.')).toBeDefined();
  });

  it('offers a visitor no way to read it', async () => {
    await openStatus({ viewer: null });

    expect(screen.queryByRole('button', { name: 'Sync now' })).toBeNull();
  });
});
