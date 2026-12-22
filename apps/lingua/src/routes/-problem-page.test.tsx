// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getHome } from '#site/lib/loaders.fixture';
import { hrefOf, openPage, press } from '#site/lib/page-stage.fixture';
import { siteOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const visitor = { site: siteOf({ viewer: null }) };

describe('a sign-in that did not finish', () => {
  it.each([
    ['sign-in-refused', 'GitHub did not confirm the sign-in'],
    ['sign-in-expired', 'This sign-in link expired'],
  ])('says why for %s, and offers to start again', async (reason, title) => {
    await openPage(`/problem?reason=${reason}`, visitor);

    expect(screen.getByText(title)).toBeDefined();
    expect(hrefOf('Sign in again')).toBe('/auth/login?to=%2F');
    expect(hrefOf('Go home')).toBe('/');
  });

  it('leads to the setup when no GitHub app signs people in', async () => {
    await openPage('/problem?reason=sign-in-unavailable', visitor);

    expect(screen.getByText('Sign-in is not set up yet')).toBeDefined();
    expect(hrefOf('Open setup')).toBe('/setup');
    expect(screen.queryByRole('link', { name: 'Sign in again' })).toBeNull();
  });

  it('leads home from a reason it does not know', async () => {
    await openPage('/problem?reason=gremlins', visitor);

    expect(screen.getByText('Something went wrong')).toBeDefined();
    expect(hrefOf('Go home')).toBe('/');
  });
});

describe('a page that cannot be shown', () => {
  it('leads to the projects from an address Lingua has no page at', async () => {
    await openPage('/nowhere', visitor);

    expect(screen.getByText('Page not found')).toBeDefined();
    expect(hrefOf('Go to projects')).toBe('/');
  });

  it('tries again when its data did not load', async () => {
    const router = await openPage('/setup', visitor);
    getHome.mockRejectedValueOnce(new Error('offline'));
    await router.navigate({ to: '/' });
    await screen.findByText('This page could not load');

    await press('Try again');

    await waitFor(() => expect(screen.getByText('No project yet')).toBeDefined());
  });
});
