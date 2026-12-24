// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConsoleScreen } from './console-screen.component';

vi.mock('#mobile/components/titled-page.component', () => ({
  TitledPage: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

function shown(page: ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConsoleScreen>{page}</ConsoleScreen>
    </QueryClientProvider>,
  );
}

const broken = { now: true };

function Page() {
  if (broken.now) {
    throw new TypeError('Intl.RelativeTimeFormat is not a constructor');
  }
  return <span>page</span>;
}

describe('a console page that throws while drawing', () => {
  it('says what went wrong in its place', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    broken.now = true;
    shown(<Page />);

    expect(screen.getByText('crash.title')).toBeTruthy();
    expect(screen.getByText('Intl.RelativeTimeFormat is not a constructor')).toBeTruthy();
  });

  it('draws the page again when asked to', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    broken.now = true;
    shown(<Page />);

    broken.now = false;
    fireEvent.click(screen.getByText('error.retry'));

    expect(screen.getByText('page')).toBeTruthy();
  });
});
