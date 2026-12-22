// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { hrefOf, openPage } from '#site/lib/page-stage.fixture';
import { ada, projectOf, siteOf } from '#site/lib/views.fixture';
import type { ProjectSummary } from '#site/lib/views';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const openHome = (...projects: ProjectSummary[]) =>
  openPage('/', { home: { viewer: ada, projects } });

const openAsVisitor = ({ signIn }: { signIn: boolean }) =>
  openPage('/', {
    site: siteOf({ viewer: null, signIn }),
    home: { viewer: null, projects: [] },
  });

describe('the projects of a Lingua', () => {
  it('lists each with its source, its languages and its branch, the whole card a link', async () => {
    await openHome(projectOf(), projectOf({ id: 'acme/site', source: null, locales: 1 }));

    expect(screen.getByText('From English · 2 languages · main')).toBeDefined();
    expect(screen.getByText('No source language · 1 language · main')).toBeDefined();
    expect(hrefOf('Open acme/app')).toBe('/acme/app');
    expect(hrefOf('Open acme/site')).toBe('/acme/site');
  });

  it('says when a project was last read, or that it never was', async () => {
    const syncedAt = Math.floor(Date.now() / 1000);

    await openHome(projectOf({ syncedAt }), projectOf({ id: 'acme/site' }));

    expect(screen.getByText(/^Synced /)).toBeDefined();
    expect(screen.getByText('Not read yet')).toBeDefined();
  });

  it('says what is wrong with a project: its lingua.json first, then its last read', async () => {
    const failed = { kind: 'failed', error: 'GitHub answered 502' } as const;

    await openHome(
      projectOf({ error: 'projects is missing', sync: failed }),
      projectOf({ id: 'acme/site', sync: { kind: 'failed', error: 'GitHub answered 503' } }),
    );

    expect(screen.getByText('projects is missing')).toBeDefined();
    expect(screen.queryByText('GitHub answered 502')).toBeNull();
    expect(screen.getByText('GitHub answered 503')).toBeDefined();
  });

  it('leads to the setup while no project is listed', async () => {
    await openHome();

    expect(screen.getByText('No project yet')).toBeDefined();
    expect(hrefOf('Set up Lingua')).toBe('/setup');
  });

  it('says how to translate in three steps', async () => {
    await openHome();

    expect(screen.getByText('1. Pick a language')).toBeDefined();
    expect(screen.getByText('3. Send')).toBeDefined();
  });
});

describe('a visitor on the home page', () => {
  it('is offered to sign in', async () => {
    await openAsVisitor({ signIn: true });

    expect(hrefOf('Sign in to translate')).toBe('/auth/login?to=%2F');
  });

  it('is not, on a Lingua nobody can sign in to', async () => {
    await openAsVisitor({ signIn: false });

    expect(screen.queryByRole('link', { name: 'Sign in to translate' })).toBeNull();
    expect(hrefOf('Set up sign-in')).toBe('/setup');
  });
});
