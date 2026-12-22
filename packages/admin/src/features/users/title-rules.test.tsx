// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import type { RuledTitle } from '@kromatv/client/admin';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ search: vi.fn(), onRule: vi.fn() }));

vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAdminHost: () => ({ client: { media: { search: api.search } } }),
}));

import { TitleRules } from './title-rules.component';

const { render, clearPressGuard } = createInputTestHost();

const RULED: RuledTitle[] = [
  { id: 'm1', name: 'Alien', kind: 'movie', rule: 'block' },
  { id: 's1', name: 'Bluey', kind: 'show', rule: 'allow' },
];

const HITS = [
  { type: 'movie', item: { id: 'm2', title: 'Arrival', year: 2016 } },
  { type: 'show', show: { id: 's2', title: 'Severance', year: null } },
  { type: 'person', person: { id: 'p1', name: 'Amy Adams' } },
];

function show(titles: readonly RuledTitle[], onRule?: typeof api.onRule) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      {onScreen(
        <QueryClientProvider client={queries}>
          <TitleRules titles={titles} onRule={onRule} />
        </QueryClientProvider>,
      )}
    </KitProvider>,
  );
}

function press(name: string) {
  clearPressGuard();
  const last = screen.getAllByRole('button', { name }).at(-1);
  if (last) {
    fireEvent.click(last);
  }
}

beforeEach(() => {
  api.search.mockResolvedValue({ results: HITS });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("a profile's blocked and allowed titles", () => {
  it('says so when there is none', () => {
    show([]);

    expect(screen.getByText('No title is blocked or allowed.')).toBeTruthy();
  });

  it('lists each title with its rule, and nothing to change before the password', () => {
    show(RULED);

    expect(screen.getByText('Alien')).toBeTruthy();
    expect(screen.getByText('Blocked')).toBeTruthy();
    expect(screen.getByText('Allowed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(screen.queryByLabelText('Find a title')).toBeNull();
  });

  it('lifts a rule once the password is in', () => {
    show(RULED, api.onRule);

    press('Remove');

    expect(api.onRule).toHaveBeenCalledWith('s1', null);
  });

  it('says why the search failed', async () => {
    api.search.mockRejectedValue(new KromaApiError(500, 'broken', { error: 'The disk is full' }));
    show(RULED, api.onRule);

    fireEvent.change(screen.getByLabelText('Find a title'), { target: { value: 'arr' } });

    expect(await screen.findByText('The disk is full')).toBeTruthy();
  });

  it('finds films and shows to block or allow, and leaves people out', async () => {
    show([], api.onRule);

    fireEvent.change(screen.getByLabelText('Find a title'), { target: { value: 'ar' } });

    expect(await screen.findByText('Arrival')).toBeTruthy();
    expect(screen.getByText('2016')).toBeTruthy();
    expect(screen.getByText('Severance')).toBeTruthy();
    expect(screen.queryByText('Amy Adams')).toBeNull();
    press('Allow');
    expect(api.onRule).toHaveBeenCalledWith('s2', 'allow');
    press('Block');
    expect(api.onRule).toHaveBeenCalledWith('s2', 'block');
  });
});
