// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowHolding, windowWidth } from '#ui/testing';
import { type PageBar, PageBarContext, PageHeader } from './page-header.component';

const repeats: PageBar = { name: vi.fn(), title: 'page' };
const holds: PageBar = { name: vi.fn(), title: 'bar' };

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

  it('leaves the title to a bar that holds it, and keeps the action beside the subtitle', () => {
    windowWidth(390);

    render(<PageBarContext value={holds}>{libraries}</PageBarContext>);

    expect(holds.name).toHaveBeenCalledWith('Libraries');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(rowHolding(screen.getByLabelText('Add'), '3 folders watched')).not.toBeNull();
  });

  it('takes no room at all when the bar holds all it has to say', () => {
    const { container } = render(<PageBarContext value={holds}>{users(1)}</PageBarContext>);

    expect(container.childElementCount).toBe(0);
  });
});
