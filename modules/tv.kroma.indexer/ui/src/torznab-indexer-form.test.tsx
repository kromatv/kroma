// @vitest-environment jsdom
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { IndexerView } from './api.gen';
import { TORZNAB_INDEXER } from './indexer.fixture';
import { TorznabIndexerForm } from './torznab-indexer-form.component';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function form(answers: Answers = {}, indexer: IndexerView = TORZNAB_INDEXER) {
  const ended: boolean[] = [];
  const host = moduleHost(answers);
  inputHost.render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <I18nProvider locale="en">
        <TorznabIndexerForm indexer={indexer} end={(saved) => ended.push(saved)} />
      </I18nProvider>
    </KitProvider>,
    { wrapper: host.wrapper },
  );
  inputHost.clearPressGuard();
  return { host, ended };
}

function click(label: string) {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByLabelText(label));
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const saveIsHeld = () => screen.getByLabelText('Save').getAttribute('aria-disabled') === 'true';

describe('the Torznab indexer form', () => {
  it('saves every field, trimmed and parsed', async () => {
    const { host, ended } = form({ 'PUT /indexers/ix2': TORZNAB_INDEXER });

    fill('Name', ' Prowlarr ');
    fill('API key', 'secret');
    fill('Categories', '2000, 5000');
    fill('Priority', '5');
    click('Save');

    await waitFor(() => expect(ended).toEqual([true]));
    expect(host.requests).toContainEqual({
      route: 'PUT /indexers/ix2',
      body: {
        name: 'Prowlarr',
        url: 'https://jackett.lan/api',
        apiKey: 'secret',
        categories: [2000, 5000],
        priority: 5,
      },
    });
  });

  it('keeps the stored key when its field is left empty', async () => {
    const { host } = form({ 'PUT /indexers/ix2': TORZNAB_INDEXER });

    click('Save');

    await waitFor(() =>
      expect(host.requests).toContainEqual(
        expect.objectContaining({ body: expect.objectContaining({ apiKey: null }) }),
      ),
    );
  });

  it('says a key is stored when the indexer has one', () => {
    form();

    expect(screen.getByText('A key is stored. Leave empty to keep it.')).toBeTruthy();
  });

  it('says nothing about a key the indexer does not have', () => {
    form({}, { ...TORZNAB_INDEXER, hasApiKey: false });

    expect(screen.queryByText('A key is stored. Leave empty to keep it.')).toBeNull();
  });

  it('holds Save while the name is empty', () => {
    form();

    fill('Name', '  ');

    expect(saveIsHeld()).toBe(true);
  });

  it('holds Save while the URL is empty', () => {
    form();

    fill('Torznab URL', '');

    expect(saveIsHeld()).toBe(true);
  });

  it('saves an engine row that has no URL', async () => {
    const engineRow = { ...TORZNAB_INDEXER, kind: 'tamilmv', url: '', hasApiKey: false };
    const { host, ended } = form({ 'PUT /indexers/ix2': engineRow }, engineRow);

    fill('Name', '1TamilMV');
    click('Save');

    await waitFor(() => expect(ended).toEqual([true]));
    expect(host.requests).toContainEqual(
      expect.objectContaining({ body: expect.objectContaining({ name: '1TamilMV', url: null }) }),
    );
  });

  it('deletes the indexer', async () => {
    const { host, ended } = form({ 'DELETE /indexers/ix2': { indexers: [] } });

    click('Delete');

    await waitFor(() => expect(ended).toEqual([true]));
    expect(host.requests.map((r) => r.route)).toEqual(['DELETE /indexers/ix2']);
  });

  it('shows why a save failed and stays open', async () => {
    const { ended } = form({ 'PUT /indexers/ix2': new Error('bad api key') });

    click('Save');

    expect(await screen.findByText('bad api key')).toBeTruthy();
    expect(ended).toEqual([]);
  });

  it('closes without saving on cancel', () => {
    const { host, ended } = form();

    click('Cancel');

    expect(ended).toEqual([false]);
    expect(host.requests).toEqual([]);
  });
});
