// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowHolding, windowWidth } from '#ui/testing';
import { type PageBar, PageBarContext, PageHeader } from './page-header.component';

const repeats: PageBar = { name: vi.fn(), title: 'page', hold: vi.fn() };
const holds: PageBar = { name: vi.fn(), title: 'bar', hold: vi.fn() };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  windowWidth(0);
});

const users = (count: number) => (
  <PageHeader.Root>
    <PageHeader.Title suffix={`${count}`} icon="user">
      Users of {'KROMA'}
    </PageHeader.Title>
  </PageHeader.Root>
);

const libraries = (
  <PageHeader.Root>
    <PageHeader.Title>Libraries</PageHeader.Title>
    <PageHeader.Subtitle>3 folders watched</PageHeader.Subtitle>
    <PageHeader.Actions>
      <PageHeader.Action icon="plus" label="Add" />
    </PageHeader.Actions>
  </PageHeader.Root>
);

describe('a page header under a bar of the shell', () => {
  it('tells the bar its words, once for as long as they stay the same', () => {
    const { rerender } = render(<PageBarContext value={repeats}>{users(1)}</PageBarContext>);

    rerender(<PageBarContext value={repeats}>{users(2)}</PageBarContext>);

    expect(vi.mocked(repeats.name).mock.calls).toEqual([['Users of KROMA']]);
    expect(screen.getByRole('heading').textContent).toContain('Users of KROMA');
  });

  it('tells the bar a number too, and leaves out what is not a word', () => {
    render(
      <PageBarContext value={repeats}>
        <PageHeader.Title>
          Season {2}
          <hr />
        </PageHeader.Title>
      </PageBarContext>,
    );

    expect(repeats.name).toHaveBeenCalledWith('Season 2');
  });

  it('leaves the title and the action to a bar that holds them', () => {
    windowWidth(390);

    render(<PageBarContext value={holds}>{libraries}</PageBarContext>);

    expect(holds.name).toHaveBeenCalledWith('Libraries');
    expect(holds.hold).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ icon: 'plus', label: 'Add' }),
    );
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('3 folders watched')).toBeTruthy();
  });

  it('takes its action back out of the bar as it leaves', () => {
    const { rerender } = render(<PageBarContext value={holds}>{libraries}</PageBarContext>);
    const [id] = vi.mocked(holds.hold).mock.calls[0] ?? [];

    rerender(<PageBarContext value={holds}>{users(1)}</PageBarContext>);

    expect(vi.mocked(holds.hold).mock.lastCall).toEqual([id, null]);
  });

  it('keeps its action beside the title where the bar only repeats that title', () => {
    windowWidth(390);

    render(<PageBarContext value={repeats}>{libraries}</PageBarContext>);

    expect(repeats.hold).not.toHaveBeenCalled();
    expect(rowHolding(screen.getByRole('button', { name: 'Add' }), 'Libraries')).not.toBeNull();
  });

  it('takes no room at all when the bar holds all it has to say', () => {
    const { container } = render(<PageBarContext value={holds}>{users(1)}</PageBarContext>);

    expect(container.childElementCount).toBe(0);
  });
});
