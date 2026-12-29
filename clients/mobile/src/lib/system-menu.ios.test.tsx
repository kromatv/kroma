import type { HeldGroup, HeldLine } from '@kromatv/ui/kit';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import type { HeldGroup as Section } from '../../modules/held-menu';

interface AreaProps {
  fill?: string;
  corner: number;
  rim: number;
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
    HeldMenuView: ({
      fill,
      corner,
      rim,
      dark,
      onHold,
      onOpenChange,
      children,
    }: Readonly<AreaProps>) => (
      <section
        aria-label="lifted"
        data-fill={fill}
        data-corner={corner}
        data-rim={rim}
        data-dark={dark}
      >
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
  useTheme: () => ({ colors: { surface1: '#141417', bg: '#0A0A0C' } }),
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

const group = (over: Partial<HeldGroup>): HeldGroup => ({
  label: undefined,
  row: false,
  lines: [],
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

  const { fill, corner, rim } = screen.getByRole('region', { name: 'lifted' }).dataset;
  expect([fill, corner, rim]).toEqual(['#141417', '14', '0']);
  expect(onHold).toHaveBeenCalledOnce();
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
});

it.each([
  ['as it stands, with nothing under it', 'bare', [undefined, '0', '0']],
  ['on the ground of the page, with a rim of it around a poster', 'page', ['#0A0A0C', '18', '8']],
] as const)('lifts a tile %s', (_how, lift, plate) => {
  render(
    <systemMenu.Area lift={lift} onHold={vi.fn()} onOpenChange={vi.fn()}>
      <p>Attic</p>
    </systemMenu.Area>,
  );

  const { fill, corner, rim } = screen.getByRole('region', { name: 'lifted' }).dataset;
  expect([fill, corner, rim]).toEqual(plate);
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
  const inside = group({ lines: [line({ id: 'menu/move/cabin' })] });
  const groups = [
    group({ label: 'Server', lines: [line({ id: 'menu/remove', icon: 'trash', danger: true })] }),
    group({ row: true, lines: [line({ id: 'menu/move', icon: 'folder', groups: [inside] })] }),
  ];
  const onPick = vi.fn();
  render(<systemMenu.Lines groups={groups} onPick={onPick} />);

  press('pick');

  expect(native.listed.at(-1)).toMatchObject([
    {
      label: 'Server',
      row: false,
      actions: [{ id: 'menu/remove', symbol: 'trash', danger: true }],
    },
    {
      label: '',
      row: true,
      actions: [{ id: 'menu/move', groups: [{ actions: [{ label: 'Line' }] }] }],
    },
  ]);
  expect(onPick).toHaveBeenCalledExactlyOnceWith('menu/remove');
});
