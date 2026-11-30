// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/web-runtime.fixture';
import { TitleToolbar } from './title-toolbar.component';

const seen = vi.hoisted(() => ({ permissions: Array.of<string>() }));

vi.mock('#web/shared/lib/auth', () => ({
  useAuth: () => ({ user: { permissions: seen.permissions } }),
}));

const SHOWN = {
  title: 'The Office',
  originalTitle: null,
  tagline: null,
  directors: [],
  cast: [],
  studios: [],
  ageRating: null,
  year: 2005,
  overview: null,
  genres: [],
  poster: null,
  backdrop: null,
};

const TREATMENTS = { treatments: [{ key: 'probe', status: 'done' }] };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function show(kind: 'item' | 'show', permissions: string[]) {
  seen.permissions = permissions;
  const pipeline = {
    item: vi.fn().mockResolvedValue(TREATMENTS),
    show: vi.fn().mockResolvedValue(TREATMENTS),
  };
  const runtime = createWebTestRuntime({ pipeline });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WebRuntimeProvider value={runtime}>
        <I18nProvider locale="en">
          <KitProvider>
            <TitleToolbar kind={kind} id="s1" title="The Office" shown={SHOWN} seasons={[1]} />
          </KitProvider>
        </I18nProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>,
  );
  return pipeline;
}

it('shows nothing to a person who looks after nothing', () => {
  const asked = show('show', []);

  expect(screen.queryByRole('button')).toBeNull();
  expect(asked.show).not.toHaveBeenCalled();
});

it('offers the menu alone to someone who manages the library', () => {
  const asked = show('item', ['library.manage']);

  expect(screen.getByRole('button', { name: 'Manage' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Treatments' })).toBeNull();
  expect(asked.item).not.toHaveBeenCalled();
});

it.each(['item', 'show'] as const)(
  'waits for the treatments of a %s before an admin sees the line',
  async (kind) => {
    const asked = show(kind, ['settings.manage', 'library.manage']);

    expect(screen.queryByRole('button', { name: 'Manage' })).toBeNull();

    expect(await screen.findByRole('button', { name: 'Treatments' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Manage' })).toBeTruthy();
    expect(asked[kind]).toHaveBeenCalledWith('s1');
  },
);
