// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { type ConsoleLevel, ConsoleScreen } from './console-screen.component';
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

function shown(layout: ConsoleLayout, level?: ConsoleLevel, page: ReactNode = <span>page</span>) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConsoleLayoutContext value={layout}>
        <ConsoleScreen level={level}>{page}</ConsoleScreen>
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
    shown('stack', 'index');

    expect(screen.getByText('nav.account')).toBeTruthy();
  });

  it('leaves the way back to the sidebar beside a page', () => {
    shown('split');

    expect(screen.queryByText('nav.server')).toBeNull();
    expect(screen.getByText('page')).toBeTruthy();
  });

  it('keeps the way back of a page under one beside the menu', () => {
    shown('split', 'detail');

    expect(screen.getByText('common.back')).toBeTruthy();
  });

  it('goes back when its way back is pressed', () => {
    shown('stack', 'detail');

    fireEvent.click(screen.getByText('common.back'));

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
    shown('stack', 'page', <Page />);

    expect(screen.getByText('crash.title')).toBeTruthy();
    expect(screen.getByText('Intl.RelativeTimeFormat is not a constructor')).toBeTruthy();
    expect(screen.getByText('nav.server')).toBeTruthy();
  });

  it('draws the page again when asked to', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    broken.now = true;
    shown('stack', 'page', <Page />);

    broken.now = false;
    fireEvent.click(screen.getByText('error.retry'));

    expect(screen.getByText('page')).toBeTruthy();
  });
});
