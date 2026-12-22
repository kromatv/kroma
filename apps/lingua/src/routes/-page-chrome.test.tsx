// @vitest-environment jsdom
import { layout } from '@kromatv/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSite } from '#site/lib/loaders.fixture';
import { hrefOf, openPage, PHONE, press } from '#site/lib/page-stage.fixture';
import { ada, siteOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const visitor = { site: siteOf({ viewer: null }) };

const currentIn = (name: string) =>
  screen
    .getAllByRole('link', { name })
    .some((link) => link.getAttribute('aria-current') === 'page');

function measuredAround(node: Element): Element {
  const around = node.parentElement;
  if (!around || '__reactLayoutHandler' in around) {
    return around ?? node;
  }
  return measuredAround(around);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the header', () => {
  it('marks the section the page is in', async () => {
    await openPage('/setup', {});

    expect(currentIn('Status')).toBe(true);
    expect(currentIn('My contributions')).toBe(false);
  });

  it('hides the contributions from a visitor, who can sign in instead', async () => {
    await openPage('/setup', visitor);

    expect(screen.queryByRole('link', { name: 'My contributions' })).toBeNull();
    expect(hrefOf('Sign in with GitHub')).toBe('/auth/login?to=%2Fsetup');
  });

  it('keeps every way in on a phone, in fewer words', async () => {
    await openPage('/setup', {}, PHONE);

    expect(screen.getByRole('link', { name: 'Contributions' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Search and commands' })).toBeDefined();
  });

  it('lets a visitor sign in from a phone', async () => {
    await openPage('/setup', visitor, PHONE);

    expect(hrefOf('Sign in with GitHub')).toBe('/auth/login?to=%2Fsetup');
  });

  it('leaves the set up of the sign-in to a wide window', async () => {
    await openPage('/', { site: siteOf({ viewer: null, signIn: false }) }, PHONE);

    expect(screen.queryByRole('link', { name: 'Set up sign-in' })).toBeNull();
  });
});

describe('a header pinned over the page', () => {
  it('keeps what the browser scrolls to clear of it, as tall as it stands', async () => {
    await openPage('/setup', {});

    layout(measuredAround(screen.getByLabelText('Lingua home')), { height: 63 });

    expect(document.documentElement.style.scrollPaddingTop).toBe('63px');
  });
});

describe('the account of a translator', () => {
  it('says who is signed in, and leads to their work and their profile', async () => {
    await openPage('/setup', {});

    await press('Account, signed in as ada');

    expect(screen.getByText('@ada')).toBeDefined();
    expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Your GitHub profile').getAttribute('href')).toBe(
      'https://github.com/ada',
    );
  });

  it('goes by the login of an account with no name', async () => {
    await openPage('/setup', { site: siteOf({ viewer: { ...ada, name: null } }) });

    await press('Account, signed in as ada');

    expect(screen.getAllByText('ada').length).toBeGreaterThan(0);
  });

  it('signs out, and shows the page as a visitor sees it', async () => {
    const ended = vi.fn(() => Promise.resolve(new Response(null)));
    await openPage('/setup', {});
    vi.stubGlobal('fetch', ended);
    getSite.mockResolvedValue(visitor.site);

    await press('Account, signed in as ada');
    await press('Sign out', 'menuitem');

    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Sign in with GitHub' })).toBeDefined(),
    );
    expect(ended).toHaveBeenCalledWith(
      '/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'same-origin' }),
    );
  });
});

describe('the theme', () => {
  it('changes to the one picked, and the button says which', async () => {
    await openPage('/setup', {});

    await press('Theme: System');
    await press('Dark theme', 'menuitem');

    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeDefined();
  });
});
