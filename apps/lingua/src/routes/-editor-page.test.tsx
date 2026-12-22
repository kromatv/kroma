// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getNamespace } from '#site/lib/loaders.fixture';
import { hrefOf, openPage, PHONE, press, type } from '#site/lib/page-stage.fixture';
import { localeOf, namespaceViewOf, rowOf, siteOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const SAVE = rowOf('nav.save', { source: 'Save' });
const CLOSE = rowOf('nav.close', { source: 'Close', current: 'Fermer', state: 'translated' });

describe('a section of a language', () => {
  it('asks the server for the file the address names, folders included', async () => {
    await openPage('/acme/app/fr/admin/backup', {
      namespace: namespaceViewOf({ file: 'admin/backup' }),
    });

    expect(getNamespace).toHaveBeenLastCalledWith({
      data: { id: 'acme/app', locale: 'fr', file: 'admin/backup' },
    });
    expect(screen.getByRole('heading', { name: 'admin/backup' })).toBeDefined();
  });

  it('counts its messages and rounds down how much of them reads in the language', async () => {
    const rows = [SAVE, CLOSE, rowOf('nav.open', { draft: 'Ouvrir' })];

    await openPage('/acme/app/fr/nav', { namespace: namespaceViewOf({ rows }) });

    expect(screen.getByText('French · 3 messages · 66% translated')).toBeDefined();
  });

  it('names the page after the file, the language and the project', async () => {
    const router = await openPage('/acme/app/fr/nav', { namespace: namespaceViewOf() });

    const titles = router.state.matches.at(-1)?.meta;

    expect(titles).toEqual([{ title: 'nav · French · acme/app · Lingua' }]);
  });

  it('leads back to the language from a section the source does not have', async () => {
    const router = await openPage('/acme/app/fr/gone', {});

    expect(screen.getByText('No such section')).toBeDefined();
    expect(screen.getByText('The source has no gone section.')).toBeDefined();
    expect(hrefOf('See every section')).toBe('/acme/app/fr');
    expect(router.state.matches.at(-1)?.meta).toEqual([{ title: 'gone · fr · acme/app · Lingua' }]);
  });
});

describe('the list of messages', () => {
  it('narrows to what a search mentions, and says how many are left', async () => {
    await openPage('/acme/app/fr/nav', { namespace: namespaceViewOf({ rows: [SAVE, CLOSE] }) });

    type('Search this section', 'fermer');

    expect(screen.getByText('Showing 1 of 2 messages')).toBeDefined();
    expect(screen.queryByText('nav.save')).toBeNull();
    expect(screen.getByText('nav.close')).toBeDefined();
  });

  it('offers every message again when a search finds none', async () => {
    await openPage('/acme/app/fr/nav', { namespace: namespaceViewOf({ rows: [SAVE, CLOSE] }) });

    type('Search this section', 'zebra');
    expect(screen.getByText('No message matches')).toBeDefined();
    await press('Show every message');

    expect(screen.getByText('nav.save')).toBeDefined();
    expect(screen.getByText('nav.close')).toBeDefined();
  });

  it('says there is nothing left once the last missing message is written', async () => {
    const written = rowOf('nav.save', { draft: 'Enregistrer' });
    const router = await openPage('/acme/app/fr/nav', {
      namespace: namespaceViewOf({ rows: [SAVE] }),
    });
    getNamespace.mockResolvedValue(namespaceViewOf({ rows: [written] }));

    await press('Missing');
    await router.invalidate();
    await waitFor(() => expect(screen.getByText('Not sent')).toBeDefined());
    await press('Missing');

    expect(screen.getByText('Nothing left here')).toBeDefined();
  });

  it('shows a note every message carries once, and a message its own', async () => {
    const rows = [
      rowOf('nav.save', { notes: ['Buttons are verbs'] }),
      rowOf('nav.close', { notes: ['Buttons are verbs', 'Closes the menu'] }),
    ];

    await openPage('/acme/app/fr/nav', { namespace: namespaceViewOf({ rows }) });

    expect(screen.getAllByText('Buttons are verbs')).toHaveLength(1);
    expect(screen.getByText('Closes the menu')).toBeDefined();
  });

  it('keeps the search short on a phone and leaves the shortcuts out', async () => {
    await openPage('/acme/app/fr/nav', { namespace: namespaceViewOf() }, PHONE);

    expect(screen.getByPlaceholderText('Search messages')).toBeDefined();
    expect(screen.queryByLabelText('Keyboard shortcuts')).toBeNull();
  });
});

describe('a visitor', () => {
  const visited = {
    site: siteOf({ viewer: null }),
    namespace: namespaceViewOf({
      viewer: null,
      locale: localeOf(),
      rows: [SAVE, { ...CLOSE, state: 'outdated' as const }],
    }),
  };

  it('reads the translations without a field to write in or a way to confirm', async () => {
    await openPage('/acme/app/fr/nav', visited);

    expect(screen.getByText('Fermer')).toBeDefined();
    expect(screen.getByText('Not translated yet')).toBeDefined();
    expect(screen.queryByLabelText('Translation of nav.save')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  });

  it('sees the placeholders of the source, which insert nowhere', async () => {
    const rows = [rowOf('nav.hello', { source: 'Hello {name}' })];

    await openPage('/acme/app/fr/nav', { ...visited, namespace: { ...visited.namespace, rows } });

    expect(screen.getByLabelText('{name}')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Insert {name}' })).toBeNull();
  });

  it('is asked to sign in, and comes back to the same section', async () => {
    await openPage('/acme/app/fr/nav', visited);

    const ways = screen.getAllByRole('link', { name: 'Sign in with GitHub' });

    expect(screen.getByText('Sign in with GitHub to edit')).toBeDefined();
    expect(ways.map((way) => way.getAttribute('href'))).toEqual([
      '/auth/login?to=%2Facme%2Fapp%2Ffr%2Fnav',
      '/auth/login?to=%2Facme%2Fapp%2Ffr%2Fnav',
    ]);
  });
});
