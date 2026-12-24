// @vitest-environment jsdom

import { KitProvider, type PageBarItem } from '@kromatv/ui/kit';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { barItemOptions } from './bar-item-options';

const BAR = { canGoBack: true };

const invite: PageBarItem = {
  icon: 'plus',
  label: 'Invite',
  onPress: vi.fn(),
};
const more: PageBarItem = {
  icon: 'dots',
  label: 'More actions',
  menu: [{ label: 'Add a Kids profile', icon: 'mood-kid', onPress: vi.fn() }],
};

const systemItems = (...items: PageBarItem[]) =>
  barItemOptions(items).unstable_headerRightItems?.(BAR);

const drawn = (...items: PageBarItem[]) =>
  render(<KitProvider config={{}}>{barItemOptions(items).headerRight?.(BAR)}</KitProvider>);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("a page's controls in the bar", () => {
  it('are buttons of the system, each named for a screen reader', () => {
    const refresh: PageBarItem = { icon: 'refresh', label: 'Check' };

    const [check, add] = systemItems(refresh, invite) ?? [];

    expect(check).toMatchObject({ type: 'button', accessibilityLabel: 'Check' });
    expect(add).toMatchObject({
      type: 'button',
      accessibilityLabel: 'Invite',
      icon: { type: 'sfSymbol', name: 'plus' },
      onPress: invite.onPress,
    });
  });

  it('open a menu of the system where one holds several', () => {
    const [menu] = systemItems(more) ?? [];

    expect(menu).toMatchObject({
      type: 'menu',
      icon: { name: 'ellipsis' },
      menu: { items: [{ type: 'action', label: 'Add a Kids profile' }] },
    });
  });

  it.each([
    ['while it waits', { ...invite, loading: true }],
    ['whose glyph the system does not have', { ...invite, icon: 'flame' }],
  ] satisfies [string, PageBarItem][])('are drawn by the kit %s', (_, item) => {
    const [custom] = systemItems(item) ?? [];

    render(
      <KitProvider config={{}}>{custom?.type === 'custom' ? custom.element : null}</KitProvider>,
    );

    expect(custom).toMatchObject({ hidesSharedBackground: true });
    expect(screen.getByRole('button', { name: 'Invite' })).toBeTruthy();
  });

  it('are drawn by the kit where the system has no buttons of its own', () => {
    drawn(more, invite);

    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));

    expect(invite.onPress).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'More actions' })).toBeTruthy();
  });

  it('leave nothing behind once the page has none', () => {
    expect(barItemOptions([])).toEqual({
      headerRight: undefined,
      unstable_headerRightItems: undefined,
    });
  });
});
