// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { type ConsolePlace, ConsoleScreen } from './console-screen.component';
import { type ConsoleLayout, ConsoleLayoutContext } from '#mobile/lib/console-layout';

const router = vi.hoisted(() => ({
  back: vi.fn(),
  canGoBack: () => true,
  replace: vi.fn(),
}));

vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('#mobile/components/ui', () => ({
  Screen: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const DETAIL: ConsolePlace = { level: 'detail', parent: 'admin.modulesTitle' };

function shown(
  layout: ConsoleLayout,
  place: ConsolePlace = {},
  page: ReactNode = <span>page</span>,
) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConsoleLayoutContext value={layout}>
        <ConsoleScreen {...place}>{page}</ConsoleScreen>
      </ConsoleLayoutContext>
    </QueryClientProvider>,
  );
}

describe('ConsoleScreen', () => {
  it('leads a page back to the console on a phone', () => {
    shown('stack');

    expect(screen.getByText('nav.server')).toBeTruthy();
  });

  it('leads the console index back to the account on a phone', () => {
    shown('stack', { level: 'index' });

    expect(screen.getByText('nav.account')).toBeTruthy();
  });

  it('leaves the way back to the sidebar beside a page', () => {
    shown('split');

    expect(screen.queryByText('nav.server')).toBeNull();
    expect(screen.getByText('page')).toBeTruthy();
  });

  it('names the page a page under one leads back to', () => {
    shown('stack', DETAIL);

    expect(screen.getByText('admin.modulesTitle')).toBeTruthy();
    expect(screen.queryByText('common.back')).toBeNull();
  });

  it('keeps the way back of a page under one beside the menu', () => {
    shown('split', DETAIL);

    expect(screen.getByText('admin.modulesTitle')).toBeTruthy();
  });

  it('goes back when its way back is pressed', () => {
    shown('stack', DETAIL);

    fireEvent.click(screen.getByText('admin.modulesTitle'));

    expect(router.back).toHaveBeenCalledOnce();
  });
});

const broken = { now: true };

function Page() {
  if (broken.now) {
    throw new TypeError('Intl.RelativeTimeFormat is not a constructor');
  }
  return <span>page</span>;
}

describe('a console page that throws while drawing', () => {
  it('says what went wrong in its place and keeps the way back', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    broken.now = true;
    shown('stack', {}, <Page />);

    expect(screen.getByText('crash.title')).toBeTruthy();
    expect(screen.getByText('Intl.RelativeTimeFormat is not a constructor')).toBeTruthy();
    expect(screen.getByText('nav.server')).toBeTruthy();
  });

  it('draws the page again when asked to', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    broken.now = true;
    shown('stack', {}, <Page />);

    broken.now = false;
    fireEvent.click(screen.getByText('error.retry'));

    expect(screen.getByText('page')).toBeTruthy();
  });
});
