// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { type ConsoleLayout, ConsoleLayoutContext } from '#mobile/lib/console-layout';
import { ConsoleScreen } from './console-screen.component';
import type { TitledPageProps } from './titled-page.component';

vi.mock('#mobile/components/titled-page.component', () => ({
  TitledPage: ({ children, title }: Readonly<TitledPageProps>) => (
    <main aria-label={title}>{children}</main>
  ),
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

const page = (layout: ConsoleLayout, title?: TitledPageProps['title']) => (
  <QueryClientProvider client={new QueryClient()}>
    <ConsoleLayoutContext value={layout}>
      <ConsoleScreen title={title}>page</ConsoleScreen>
    </ConsoleLayoutContext>
  </QueryClientProvider>
);

describe('where a console page says its name', () => {
  it.each([
    ['stack', undefined, 'bar'],
    ['stack', 'page', 'page'],
    ['split', undefined, 'page'],
    ['split', 'bar', 'bar'],
  ] as const)('laid out as a %s, asked for %s: in the %s', (layout, asked, place) => {
    render(page(layout, asked));

    expect(screen.getByRole('main').getAttribute('aria-label')).toBe(place);
  });
});
