// @vitest-environment jsdom
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { IndexerTestResult, IndexerView } from './api.gen';
import { IndexerCard } from './indexer-card.component';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

const INDEXER: IndexerView = {
  id: 'ix1',
  kind: 'torznab',
  name: 'Jackett',
  url: 'http://jackett.lan/api',
  enabled: true,
  priority: 0,
  categories: [2000],
  hasApiKey: true,
  configuredSettings: [],
  createdAt: 0,
};

const PASSED: IndexerTestResult = {
  ok: true,
  latencyMs: 42,
  serverTitle: 'Jackett',
  supportsTmdb: false,
};

function card(ix: IndexerView, answers: Answers = {}) {
  const host = moduleHost(answers);
  inputHost.render(onScreen(<IndexerCard ix={ix} onEdit={() => undefined} />), {
    wrapper: host.wrapper,
  });
  inputHost.clearPressGuard();
  return host;
}

describe('an indexer card', () => {
  it('shows the last error the server recorded before any test', () => {
    card({ ...INDEXER, lastError: 'tracker timed out' });

    expect(screen.getByText('tracker timed out')).toBeTruthy();
  });

  it('shows the latency and the server a passing test reached', async () => {
    card(INDEXER, { 'POST /indexers/ix1/test': PASSED });

    fireEvent.click(screen.getByRole('button', { name: 'Test' }));

    expect(await screen.findByText('Jackett in 42 ms')).toBeTruthy();
  });

  it('shows the reason a failed test gives', async () => {
    card(INDEXER, { 'POST /indexers/ix1/test': { ...PASSED, ok: false, error: 'bad api key' } });

    fireEvent.click(screen.getByRole('button', { name: 'Test' }));

    expect(await screen.findByText('bad api key')).toBeTruthy();
  });

  it('turns the indexer off through its switch', async () => {
    const host = card(INDEXER, { 'PUT /indexers/ix1': { ...INDEXER, enabled: false } });

    fireEvent.click(screen.getByRole('switch'));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'PUT /indexers/ix1',
        body: { enabled: false },
      }),
    );
  });
});
