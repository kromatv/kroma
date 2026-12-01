// @vitest-environment jsdom
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { IndexerDefinitionDetailView, IndexerView } from './api.gen';
import { BuiltinIndexerForm } from './builtin-indexer-form.component';
import { BUILTIN_INDEXER, DEFINITION } from './indexer.fixture';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function typing(ui: ReactNode) {
  return (
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <I18nProvider locale="en">{ui}</I18nProvider>
    </KitProvider>
  );
}

async function form(
  options: Readonly<{
    indexer?: IndexerView | null;
    detail?: IndexerDefinitionDetailView;
    answers?: Answers;
  }> = {},
) {
  const ended: boolean[] = [];
  const host = moduleHost({
    'GET /indexers/definitions/yts': options.detail ?? DEFINITION,
    ...options.answers,
  });
  await act(async () => {
    inputHost.render(
      typing(
        <BuiltinIndexerForm
          definitionId="yts"
          indexer={options.indexer ?? null}
          end={(saved) => ended.push(saved)}
        />,
      ),
      { wrapper: host.wrapper },
    );
  });
  inputHost.clearPressGuard();
  return { host, ended };
}

function click(el: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(el);
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('the built-in indexer form', () => {
  it('adds the indexer with the definition and every setting it holds', async () => {
    const { host, ended } = await form({ answers: { 'POST /indexers': BUILTIN_INDEXER } });

    fill('Username', 'me');
    click(screen.getByRole('switch'));
    click(screen.getByLabelText('Save'));

    await waitFor(() => expect(ended).toEqual([true]));
    expect(host.requests).toContainEqual({
      route: 'POST /indexers',
      body: {
        url: 'https://yts.example/',
        categories: [2000, 5000],
        priority: 0,
        kind: 'builtin',
        settings: { username: 'me', apikey: '', freeleech: 'true', sort: 'seeders' },
        name: 'YTS',
        definitionId: 'yts',
      },
    });
  });

  it('saves a setting picked from its options', async () => {
    const { host } = await form({ answers: { 'POST /indexers': BUILTIN_INDEXER } });

    click(screen.getByRole('combobox'));
    click(screen.getByRole('option', { name: 'Size' }));
    click(screen.getByLabelText('Save'));

    await waitFor(() =>
      expect(host.requests).toContainEqual(
        expect.objectContaining({
          body: expect.objectContaining({ settings: expect.objectContaining({ sort: 'size' }) }),
        }),
      ),
    );
  });

  it('saves an edit to the indexer it opened on', async () => {
    const { host, ended } = await form({
      indexer: BUILTIN_INDEXER,
      answers: { 'PUT /indexers/ix1': BUILTIN_INDEXER },
    });

    click(screen.getByLabelText('Save'));

    await waitFor(() => expect(ended).toEqual([true]));
    expect(host.requests.map((r) => r.route)).toContain('PUT /indexers/ix1');
  });

  it('says a stored secret stays when it edits an indexer', async () => {
    await form({ indexer: BUILTIN_INDEXER });

    expect(await screen.findByText('A key is stored. Leave empty to keep it.')).toBeTruthy();
  });

  it('deletes the indexer it edits', async () => {
    const { host, ended } = await form({
      indexer: BUILTIN_INDEXER,
      answers: { 'DELETE /indexers/ix1': { indexers: [] } },
    });

    click(screen.getByLabelText('Delete'));

    await waitFor(() => expect(ended).toEqual([true]));
    expect(host.requests.map((r) => r.route)).toContain('DELETE /indexers/ix1');
  });

  it('shows why a save failed and stays open', async () => {
    const { ended } = await form({ answers: { 'POST /indexers': new Error('tracker refused') } });

    click(screen.getByLabelText('Save'));

    expect(await screen.findByText('tracker refused')).toBeTruthy();
    expect(ended).toEqual([]);
  });

  it('closes without saving on cancel', async () => {
    const { host, ended } = await form();

    click(screen.getByLabelText('Cancel'));

    expect(ended).toEqual([false]);
    expect(host.requests.map((r) => r.route)).toEqual(['GET /indexers/definitions/yts']);
  });

  it('holds Save while the site link is empty', async () => {
    await form({ detail: { ...DEFINITION, links: [] } });

    expect(screen.getByLabelText('Save').getAttribute('aria-disabled')).toBe('true');
  });

  it('offers the site links to pick from when the definition has several', async () => {
    const links = ['https://yts.example/', 'https://yts.mirror/'];
    const { host } = await form({
      detail: { ...DEFINITION, links, settings: [] },
      answers: { 'POST /indexers': BUILTIN_INDEXER },
    });

    click(screen.getByRole('combobox'));
    click(screen.getByRole('option', { name: 'https://yts.mirror/' }));
    click(screen.getByLabelText('Save'));

    await waitFor(() =>
      expect(host.requests).toContainEqual(
        expect.objectContaining({ body: expect.objectContaining({ url: 'https://yts.mirror/' }) }),
      ),
    );
  });
});
