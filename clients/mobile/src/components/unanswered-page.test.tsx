import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Lookup } from '#mobile/lib/offline/answer';

interface ErrorProps {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}

const app = vi.hoisted(() => ({ reachable: true, recheck: vi.fn(), push: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => ({ push: app.push }) }));
vi.mock('#mobile/components/page-header.component', () => ({
  PageHeader: ({ title }: { title?: string }) => <nav>{`back ${title ?? ''}`}</nav>,
}));
vi.mock('#mobile/components/ui', () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Loading: ({ label }: { label: string }) => <p>{label}</p>,
  ErrorView: ({ message, retryLabel, onRetry }: ErrorProps) => (
    <button type="button" onClick={onRetry}>{`${message} ${retryLabel}`}</button>
  ),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => app.reachable,
  useRecheckServer: () => app.recheck,
}));

const { UnansweredPage } = await import('./unanswered-page.component');

function lookup(over: Partial<Lookup> = {}): Lookup {
  return {
    data: undefined,
    isError: false,
    error: null,
    fetchStatus: 'fetching',
    refetch: vi.fn(),
    ...over,
  };
}

afterEach(() => {
  app.reachable = true;
});

describe('a page whose lookup has not answered', () => {
  it('keeps a way back while it waits', () => {
    render(<UnansweredPage lookup={lookup()} title="Dune" />);

    expect(screen.getByText('back Dune')).toBeTruthy();
    expect(screen.getByText('common.loading')).toBeTruthy();
  });

  it('says the server failed, then asks it again and reads again on a press', () => {
    const refetch = vi.fn();
    render(<UnansweredPage lookup={lookup({ isError: true, fetchStatus: 'idle', refetch })} />);

    fireEvent.click(screen.getByText('error.serverBody error.retry'));

    expect(screen.getByText('back')).toBeTruthy();
    expect(app.recheck).toHaveBeenCalledOnce();
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('says what the page itself could not load when it names it', () => {
    render(
      <UnansweredPage
        lookup={lookup({ isError: true, fetchStatus: 'idle' })}
        message="requests.ledgerFailed"
      />,
    );

    expect(screen.getByText('requests.ledgerFailed error.retry')).toBeTruthy();
  });

  it('says the phone kept nothing of it and leads to the downloads when the server is out of reach', () => {
    app.reachable = false;
    render(<UnansweredPage lookup={lookup({ fetchStatus: 'paused' })} title="Dune" />);

    fireEvent.click(screen.getByText('offline.downloads'));

    expect(screen.getByText('back Dune')).toBeTruthy();
    expect(screen.getByText('offline.unkeptTitle')).toBeTruthy();
    expect(app.push).toHaveBeenCalledWith('/downloads');
  });

  it('asks the server again from there on a press', () => {
    const refetch = vi.fn();
    app.reachable = false;
    render(<UnansweredPage lookup={lookup({ fetchStatus: 'paused', refetch })} />);

    fireEvent.click(screen.getByText('error.retry'));

    expect(app.recheck).toHaveBeenCalledOnce();
    expect(refetch).toHaveBeenCalledOnce();
  });
});
