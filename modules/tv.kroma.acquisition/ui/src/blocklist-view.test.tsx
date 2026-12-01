// @vitest-environment jsdom
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BlocklistView } from './blocklist-view.component';
import type { Blocked } from './api.gen';

interface Mocks {
  entries: Blocked[];
  unblock: { run: (body: { id: string }) => void; busy: boolean; error: string | null };
}

const mocks = vi.hoisted((): Mocks => ({
  entries: [],
  unblock: { run: vi.fn(), busy: false, error: null },
}));

vi.mock('./api.gen', () => ({
  useBlocklist: () => mocks.entries,
  useUnblock: () => mocks.unblock,
}));

const inputHost = createInputTestHost();

const blocked = (count: number): Blocked[] =>
  Array.from({ length: count }, (_, at) => ({
    id: `b${at}`,
    kind: 'show',
    tmdbId: at,
    releaseTitle: `Release.${at}`,
    reason: 'stalled',
    addedAt: at,
  }));

const view = () => (
  <I18nProvider locale="en">
    <BlocklistView />
  </I18nProvider>
);

beforeEach(() => {
  inputHost.clearPressGuard();
  mocks.unblock = { run: vi.fn(), busy: false, error: null };
});

afterEach(cleanup);

describe('BlocklistView', () => {
  it('shows one page of a long list', () => {
    mocks.entries = blocked(30);

    inputHost.render(view());

    expect(screen.getByText('Release.24')).toBeTruthy();
    expect(screen.queryByText('Release.25')).toBeNull();
  });

  it('reaches the rest of the list through the pager', () => {
    mocks.entries = blocked(30);
    inputHost.render(view());

    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));

    expect(screen.getByText('Release.25')).toBeTruthy();
    expect(screen.queryByText('Release.0')).toBeNull();
  });

  it('draws no pager for a list that fits on one page', () => {
    mocks.entries = blocked(25);

    inputHost.render(view());

    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('falls back to the last page once its own entries are gone', () => {
    mocks.entries = blocked(26);
    const { rerender } = inputHost.render(view());
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));

    mocks.entries = blocked(25);
    rerender(view());

    expect(screen.getByText('Release.24')).toBeTruthy();
  });

  it('unblocks the release whose action is pressed', () => {
    mocks.entries = blocked(1);
    inputHost.render(view());

    fireEvent.click(screen.getByRole('button', { name: 'acq.unblock' }));

    expect(mocks.unblock.run).toHaveBeenCalledWith({ id: 'b0' });
  });

  it('shows why the last unblock failed', () => {
    mocks.entries = blocked(1);
    mocks.unblock = { run: vi.fn(), busy: false, error: 'disk full' };

    inputHost.render(view());

    expect(screen.getByText('disk full')).toBeTruthy();
  });
});
