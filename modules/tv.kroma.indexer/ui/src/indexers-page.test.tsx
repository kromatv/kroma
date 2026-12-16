// @vitest-environment jsdom
import {
  AddEngineHost,
  AdminHostProvider,
  type AdminHostValue,
  brandedId,
  type EngineContribution,
  useAdminHost,
} from '@kromatv/module-sdk';
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, layout, measuring } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { IndexerView } from './api.gen';
import { BUILTIN_INDEXER, DEFINITION, TORZNAB_INDEXER } from './indexer.fixture';
import IndexersPage from './indexers-page.component';

const inputHost = createInputTestHost();

const ADD = 'indexers.add';

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

const ADMIN: AdminHostValue['user'] = {
  id: brandedId('UserId').parse('u1'),
  email: 'admin@kroma.test',
  username: 'admin',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
};

const BUILTIN_ENGINE: EngineContribution = {
  point: 'tv.kroma.indexer/engine',
  id: 'builtin',
  label: 'indexers.builtinKind',
  flow: 'definition',
};

const TORZNAB_ENGINE: EngineContribution = {
  point: 'tv.kroma.indexer/engine',
  id: 'torznab',
  label: 'indexers.torznab',
  fields: [
    { key: 'url', label: 'indexers.url', type: 'string' },
    { key: 'apiKey', label: 'indexers.apiKey', type: 'string' },
    { key: 'categories', label: 'indexers.categories', type: 'string' },
  ],
};

function AsAdmin({ children }: Readonly<{ children: ReactNode }>) {
  const host = useAdminHost();
  return <AdminHostProvider value={{ ...host, user: ADMIN }}>{children}</AdminHostProvider>;
}

async function show(ui: ReactNode, answers: Answers = {}) {
  const host = moduleHost(answers);
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <AddEngineHost>
            <Suspense fallback={null}>{ui}</Suspense>
          </AddEngineHost>
        </I18nProvider>
      </KitProvider>,
      { wrapper: host.wrapper },
    );
  });
  inputHost.clearPressGuard();
  return host;
}

async function page(
  options: Readonly<{
    indexers?: readonly IndexerView[];
    engines?: readonly EngineContribution[];
    answers?: Answers;
  }> = {},
) {
  const host = await show(
    <AsAdmin>
      <IndexersPage />
    </AsAdmin>,
    {
      'GET /indexers': { indexers: options.indexers ?? [] },
      'GET /modules': [
        { id: 'tv.kroma.indexer', name: 'Indexers', contributes: options.engines ?? [] },
      ],
      ...options.answers,
    },
  );
  layout(measuring(document.body), { width: 1200 });
  return host;
}

function picker() {
  const nyaa = { ...DEFINITION, id: 'nyaa', name: 'Nyaa' };
  return page({
    indexers: [TORZNAB_INDEXER, BUILTIN_INDEXER],
    engines: [BUILTIN_ENGINE],
    answers: {
      'GET /indexers/definitions': {
        definitions: [
          { ...nyaa, language: 'en-US' },
          { ...DEFINITION, language: 'en-US' },
        ],
        synced: true,
      },
      'GET /indexers/definitions/nyaa': nyaa,
    },
  });
}

function click(el: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(el);
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function pressFirst(label: string) {
  const [first] = await screen.findAllByLabelText(label);
  if (first) {
    click(first);
  }
}

describe('the indexers page', () => {
  it('turns away a user who may not manage settings', async () => {
    await show(<IndexersPage />);

    expect(screen.getByText('Access denied')).toBeTruthy();
  });

  it('says no engine is enabled when there is nothing to add with', async () => {
    await page();

    expect(await screen.findByText('No indexer configured')).toBeTruthy();
    expect(screen.getByText('No indexer engine enabled')).toBeTruthy();
    expect(screen.queryByLabelText('Torznab')).toBeNull();
  });

  it('offers one way to add an indexer, on the empty page alone', async () => {
    await page({ engines: [BUILTIN_ENGINE, TORZNAB_ENGINE] });

    expect(await screen.findAllByLabelText(ADD)).toHaveLength(1);
    expect(screen.getByText(/Add your Jackett or Prowlarr instance/)).toBeTruthy();
  });

  it('asks which kind of indexer to add when two engines can add one', async () => {
    await page({ engines: [BUILTIN_ENGINE, TORZNAB_ENGINE] });

    await pressFirst(ADD);

    expect(await screen.findByRole('menuitem', { name: 'indexers.builtinKind' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Torznab' })).toBeTruthy();
  });

  it('names an engine without a label by its id', async () => {
    await page({ engines: [BUILTIN_ENGINE, { ...TORZNAB_ENGINE, label: undefined }] });

    await pressFirst(ADD);

    expect(await screen.findByRole('menuitem', { name: 'torznab' })).toBeTruthy();
  });

  it('moves the add action to the header once an indexer exists', async () => {
    await page({ indexers: [TORZNAB_INDEXER], engines: [TORZNAB_ENGINE] });

    await screen.findByText('Jackett');

    expect(screen.getAllByLabelText(ADD)).toHaveLength(1);
  });

  it('lists the configured indexers instead of the empty page', async () => {
    await page({ indexers: [TORZNAB_INDEXER, BUILTIN_INDEXER] });

    expect(await screen.findByText('Jackett')).toBeTruthy();
    expect(screen.getByText('YTS')).toBeTruthy();
    expect(screen.queryByText('No indexer configured')).toBeNull();
  });

  it('adds a Torznab indexer from the engine form', async () => {
    const host = await page({
      engines: [TORZNAB_ENGINE],
      answers: { 'POST /indexers': TORZNAB_INDEXER },
    });
    await pressFirst(ADD);

    fill('Name', 'Jackett');
    fill('Torznab URL', 'https://jackett.lan/api');
    fill('API key', 'secret');
    fill('Categories', '2000, 5000');
    click(screen.getByLabelText('Save'));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /indexers',
        body: {
          kind: 'torznab',
          name: 'Jackett',
          url: 'https://jackett.lan/api',
          apiKey: 'secret',
          categories: [2000, 5000],
          enabled: true,
        },
      }),
    );
  });

  it('keeps the engine form open when the server adds nothing', async () => {
    await page({
      engines: [TORZNAB_ENGINE],
      answers: { 'POST /indexers': new Error('unreachable') },
    });
    await pressFirst(ADD);

    fill('Name', 'Jackett');
    click(screen.getByLabelText('Save'));

    expect(await screen.findByText('Action failed')).toBeTruthy();
  });

  it('opens the form of the definition picked for the built-in engine', async () => {
    await picker();
    await pressFirst(ADD);

    click(await screen.findByText('Nyaa'));

    expect(await screen.findByLabelText('Username')).toBeTruthy();
  });

  it('marks the definitions already added in the picker', async () => {
    await picker();

    await pressFirst(ADD);

    expect(await screen.findByText('Added')).toBeTruthy();
  });

  it('opens no form when the picker closes without a pick', async () => {
    const host = await picker();
    await pressFirst(ADD);
    await screen.findByText('Nyaa');

    await pressFirst('Close');

    await waitFor(() => expect(screen.queryByText('Nyaa')).toBeNull());
    expect(host.requests.map((r) => r.route)).not.toContain('GET /indexers/definitions/nyaa');
  });

  it('opens the edit form of an indexer from its card', async () => {
    await page({ indexers: [TORZNAB_INDEXER] });

    await pressFirst('Edit indexer');

    expect(await screen.findByDisplayValue('https://jackett.lan/api')).toBeTruthy();
  });
});
