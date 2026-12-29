import type { ContinueItem } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface TitlesProps {
  entries: readonly ContinueItem[];
  renderHeading: (title: string) => ReactNode;
}

const KEY = ['continue-watching'];

const auth = vi.hoisted((): { user: null | { id: string }; ready: boolean } => ({
  user: null,
  ready: true,
}));

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => auth }));
vi.mock('#web/shared/lib/providers/web-runtime', () => ({
  useWebRuntime: () => ({
    queries: {
      userQueries: {
        continueWatching: () => ({ queryKey: KEY, queryFn: () => new Promise(() => undefined) }),
      },
    },
  }),
}));
vi.mock('@kromatv/app', () => ({
  ContinueTitles: ({ entries, renderHeading }: Readonly<TitlesProps>) => (
    <>
      {renderHeading('Continue watching')}
      <p>{entries.length} to resume</p>
    </>
  ),
  LandscapeSkeleton: () => <p>pending</p>,
}));

import { ContinueRow } from './continue-row.component';

let cache: QueryClient;

function draw() {
  return render(
    <QueryClientProvider client={cache}>
      <I18nProvider locale="en">
        <ContinueRow />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  auth.user = { id: 'u1' };
});

describe('the continue row', () => {
  it('draws nothing until someone has signed in', () => {
    auth.user = null;

    const { container } = draw();

    expect(container.textContent).toBe('');
  });

  it('holds the shape of a rail while the titles to resume are on their way', () => {
    draw();

    expect(screen.getByText('pending')).toBeTruthy();
  });

  it('draws the titles to resume under their heading', () => {
    cache.setQueryData(KEY, [{ positionMs: 60_000 }, { positionMs: 90_000 }]);

    draw();

    expect(screen.getByRole('heading', { name: 'Continue watching' })).toBeTruthy();
    expect(screen.getByText('2 to resume')).toBeTruthy();
  });

  it('draws nothing when there is nothing to resume', () => {
    cache.setQueryData(KEY, []);

    const { container } = draw();

    expect(container.textContent).toBe('');
  });
});
