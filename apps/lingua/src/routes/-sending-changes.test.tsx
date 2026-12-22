// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiAnswering, does, drops, refuses } from '#site/lib/api.fixture';
import { getLocale } from '#site/lib/loaders.fixture';
import { hrefOf, openPage, press } from '#site/lib/page-stage.fixture';
import { localeOf, localeViewOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const FRENCH = '/acme/app/fr';
const PULL = { number: 12, url: 'https://github.com/acme/app/pull/12' };
const GITHUB = 'https://github.com/login/oauth/authorize?client_id=x';

const unsent = localeViewOf({ drafts: 2 });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the send bar', () => {
  it('stays away while there is nothing to send', async () => {
    await openPage(FRENCH, { locale: localeViewOf() });

    expect(screen.queryByRole('button', { name: /^Send/ })).toBeNull();
  });

  it('counts the changes, and links the pull request they join', async () => {
    await openPage(FRENCH, { locale: localeViewOf({ drafts: 2, proposed: 3, proposal: PULL }) });

    expect(screen.getByText('2 changes not sent yet')).toBeDefined();
    expect(
      screen.getByText('Pull request #12 is open, 3 changes waiting for a maintainer.'),
    ).toBeDefined();
    expect(hrefOf('#12')).toBe(PULL.url);
  });

  it('has nothing to send or throw away once everything is in the pull request', async () => {
    await openPage(FRENCH, { locale: localeViewOf({ proposed: 3, proposal: PULL }) });

    const send = screen.getByRole('button', { name: 'Send' });

    expect(send.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
  });
});

describe('sending the edits', () => {
  it('sends them, says which pull request holds them, and reads the page again', async () => {
    const asked = apiAnswering({
      'POST /api/proposals': does({ kind: 'proposed', ...PULL }),
    });
    await openPage(FRENCH, { locale: unsent });
    getLocale.mockResolvedValue(localeViewOf({ proposed: 2, proposal: PULL }));

    await press('Send 2 changes');

    await waitFor(() =>
      expect(screen.getAllByText('Sent to pull request #12').length).toBeGreaterThan(0),
    );
    expect(asked).toEqual([
      {
        call: 'POST /api/proposals',
        body: { project: 'acme/app', locale: 'fr', to: '/acme/app/fr' },
      },
    ]);
    expect(await screen.findByRole('link', { name: '#12' })).toBeDefined();
  });

  it('leaves for GitHub when it wants the permission first', async () => {
    apiAnswering({ 'POST /api/proposals': does({ kind: 'authorize', url: GITHUB }) });
    await openPage(FRENCH, { locale: unsent });
    const assign = vi.fn();
    vi.stubGlobal('location', { hash: '', assign });

    await press('Send 2 changes');

    await waitFor(() => expect(assign).toHaveBeenCalledWith(GITHUB));
  });

  it('says nothing when there was nothing left to send', async () => {
    apiAnswering({ 'POST /api/proposals': does({ kind: 'nothing' }) });
    await openPage(FRENCH, { locale: unsent });
    getLocale.mockResolvedValue(localeViewOf());

    await press('Send 2 changes');

    await waitFor(() => expect(screen.queryByRole('button', { name: /^Send/ })).toBeNull());
  });

  const REFUSED = [
    { when: 'the server says why', answer: refuses(409, 'Wait a little'), said: 'Wait a little' },
    { when: 'the connection drops', answer: drops, said: 'Sending failed. Try again.' },
  ];

  it.each(REFUSED)('keeps the changes and says why when $when', async ({ answer, said }) => {
    apiAnswering({ 'POST /api/proposals': answer });
    await openPage(FRENCH, { locale: unsent });

    await press('Send 2 changes');

    await waitFor(() => expect(screen.getAllByText(said).length).toBeGreaterThan(0));
    expect(screen.getAllByText('Not sent').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Send 2 changes' })).toBeDefined();
  });
});

describe('coming back from GitHub', () => {
  it('says the changes were sent, and drops that from the address', async () => {
    const router = await openPage(`${FRENCH}?sent=12`, {
      locale: localeViewOf({ proposed: 2, proposal: PULL }),
    });

    expect(screen.getByText('Sent to pull request #12')).toBeDefined();
    await waitFor(() => expect(router.state.location.href).toBe(FRENCH));
  });

  it('says why Lingua needs the permission when it was refused, and asks again', async () => {
    await openPage(`${FRENCH}?send=declined`, { locale: unsent });

    expect(screen.getByText('GitHub did not give the permission')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined();
  });

  it('says why the send failed', async () => {
    await openPage(`${FRENCH}?send=forking`, { locale: unsent });

    expect(
      screen.getByText('GitHub is still making your fork. Send again in a minute.'),
    ).toBeDefined();
  });

  it('counts the changes as before when nothing was sent', async () => {
    await openPage(`${FRENCH}?send=nothing`, { locale: unsent });

    expect(screen.getByText('2 changes not sent yet')).toBeDefined();
  });
});

describe('throwing the edits away', () => {
  it('asks first, and does nothing when the answer is no', async () => {
    const asked = apiAnswering({});
    await openPage(FRENCH, { locale: unsent });

    await press('Discard');
    const question = screen.queryByText('Discard 2 changes in French?');
    await press('Cancel');

    expect(question).not.toBeNull();
    expect(asked).toEqual([]);
  });

  it('throws them away and reads the page again', async () => {
    const asked = apiAnswering({ 'POST /api/discard': does({ discarded: 2, removed: false }) });
    const router = await openPage(FRENCH, { locale: unsent });
    getLocale.mockResolvedValue(localeViewOf());

    await press('Discard');
    await press('Discard');

    expect(await screen.findByText('Discarded 2 changes')).toBeDefined();
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Send/ })).toBeNull());
    expect(asked).toEqual([
      { call: 'POST /api/discard', body: { project: 'acme/app', locale: 'fr' } },
    ]);
    expect(router.state.location.pathname).toBe(FRENCH);
  });

  it('leaves for the project when the language they started goes with them', async () => {
    apiAnswering({ 'POST /api/discard': does({ discarded: 2, removed: true }) });
    const started = localeViewOf({ drafts: 2, locale: localeOf({ started: true }) });
    const router = await openPage(FRENCH, { locale: started });

    await press('Discard');
    await press('Discard French');

    await waitFor(() => expect(router.state.location.pathname).toBe('/acme/app'));
    expect(await screen.findByText('French discarded')).toBeDefined();
  });

  const REFUSED = [
    { when: 'the server says why', answer: refuses(409, 'A send is on'), said: 'A send is on' },
    {
      when: 'the connection drops',
      answer: drops,
      said: 'Check your connection and try again.',
    },
  ];

  it.each(REFUSED)('keeps them and says why when $when', async ({ answer, said }) => {
    apiAnswering({ 'POST /api/discard': answer });
    await openPage(FRENCH, { locale: unsent });

    await press('Discard');
    await press('Discard');

    expect(await screen.findByText('Not discarded')).toBeDefined();
    expect(screen.getByText(said)).toBeDefined();
    expect(screen.getByText('2 changes not sent yet')).toBeDefined();
  });
});
