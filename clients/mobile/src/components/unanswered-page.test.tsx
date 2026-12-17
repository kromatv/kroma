// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface ErrorProps {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}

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

const { UnansweredPage } = await import('./unanswered-page.component');

afterEach(cleanup);

describe('a page whose lookup has not answered', () => {
  it('keeps a way back while it waits', () => {
    render(<UnansweredPage lookup={{ isError: false, refetch: vi.fn() }} title="Dune" />);

    expect(screen.getByText('back Dune')).toBeTruthy();
    expect(screen.getByText('common.loading')).toBeTruthy();
  });

  it('says the server failed and asks again on a press', () => {
    const refetch = vi.fn();
    render(<UnansweredPage lookup={{ isError: true, refetch }} />);

    fireEvent.click(screen.getByText('error.serverBody error.retry'));

    expect(screen.getByText('back')).toBeTruthy();
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('says what the page itself could not load when it names it', () => {
    render(
      <UnansweredPage
        lookup={{ isError: true, refetch: vi.fn() }}
        message="requests.ledgerFailed"
      />,
    );

    expect(screen.getByText('requests.ledgerFailed error.retry')).toBeTruthy();
  });
});
