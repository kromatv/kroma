import type { HeldGroup, HeldLine } from '@kromatv/ui/kit';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import type { HeldGroup as Section } from '../../modules/held-menu';

interface AreaProps {
  fill?: string;
  corner: number;
  dark: boolean;
  onHold: () => void;
  onOpenChange: (event: { nativeEvent: { open: boolean } }) => void;
  children: ReactNode;
}

interface ItemsProps {
  groups: readonly Section[];
  onPick: (event: { nativeEvent: { id: string } }) => void;
}

const native = vi.hoisted(() => {
  const listed: (readonly Section[])[] = [];
  return {
    listed,
    ground: 'dark',
    HeldMenuView: ({ fill, corner, dark, onHold, onOpenChange, children }: Readonly<AreaProps>) => (
      <section aria-label="lifted" data-fill={fill} data-corner={corner} data-dark={dark}>
        {children}
        <button type="button" onClick={onHold}>
          hold
        </button>
        <button type="button" onClick={() => onOpenChange({ nativeEvent: { open: false } })}>
          close
        </button>
      </section>
    ),
    HeldMenuItemsView: ({ groups, onPick }: Readonly<ItemsProps>) => {
      listed.push(groups);
      return (
        <button type="button" onClick={() => onPick({ nativeEvent: { id: 'menu/remove' } })}>
          pick
        </button>
      );
    },
  };
});

vi.mock('expo', () => ({
  requireNativeView: (_module: string, view: 'HeldMenuView' | 'HeldMenuItemsView') => native[view],
}));
vi.mock('@kromatv/ui/kit', async (original) => ({
  ...(await original<typeof import('@kromatv/ui/kit')>()),
  useTheme: () => ({ colors: { surface1: '#141417' } }),
  useGround: () => native.ground,
}));

const { systemMenu } = await import('./system-menu.ios');

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const line = (over: Partial<HeldLine>): HeldLine => ({
  id: 'menu/line',
  label: 'Line',
  icon: undefined,
  danger: false,
  disabled: false,
  checked: false,
  stays: false,
  groups: [],
  ...over,
});

it('lifts a row on the ground of its list, and says when it is held and put away', () => {
  const onHold = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <systemMenu.Area lift="card" onHold={onHold} onOpenChange={onOpenChange}>
      <p>Attic</p>
    </systemMenu.Area>,
  );

  press('hold');
  press('close');

  const { fill, corner } = screen.getByRole('region', { name: 'lifted' }).dataset;
  expect([fill, corner]).toEqual(['#141417', '14']);
  expect(onHold).toHaveBeenCalledOnce();
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
});

it('lifts a tile as it stands, with nothing under it', () => {
  render(
    <systemMenu.Area lift="bare" onHold={vi.fn()} onOpenChange={vi.fn()}>
      <p>Attic</p>
    </systemMenu.Area>,
  );

  const { fill, corner } = screen.getByRole('region', { name: 'lifted' }).dataset;
  expect([fill, corner]).toEqual([undefined, '0']);
});

it.each([
  ['dark', 'true'],
  ['light', 'false'],
])('opens a menu as %s as the page, whatever the phone wears', (ground, dark) => {
  native.ground = ground;

  render(
    <systemMenu.Area lift="card" onHold={vi.fn()} onOpenChange={vi.fn()}>
      <p>Attic</p>
    </systemMenu.Area>,
  );

  expect(screen.getByRole('region', { name: 'lifted' }).dataset.dark).toBe(dark);
});

it('hands iOS each line with the glyph it has of its own, and the menus inside', () => {
  const inside: HeldGroup = { label: undefined, lines: [line({ id: 'menu/move/cabin' })] };
  const groups: HeldGroup[] = [
    { label: 'Server', lines: [line({ id: 'menu/remove', icon: 'trash', danger: true })] },
    { label: undefined, lines: [line({ id: 'menu/move', icon: 'folder', groups: [inside] })] },
  ];
  const onPick = vi.fn();
  render(<systemMenu.Lines groups={groups} onPick={onPick} />);

  press('pick');

  expect(native.listed.at(-1)).toMatchObject([
    { label: 'Server', actions: [{ id: 'menu/remove', symbol: 'trash', danger: true }] },
    { label: '', actions: [{ id: 'menu/move', groups: [{ actions: [{ label: 'Line' }] }] }] },
  ]);
  expect(onPick).toHaveBeenCalledExactlyOnceWith('menu/remove');
});
