// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HeldGroup } from '../../../modules/held-menu';
import type { Hold, HoldEntry } from './hold-menu-props';

interface HeldMenuProps {
  fill: string;
  corner: number;
  children: ReactNode;
}

interface HeldMenuItemsProps {
  groups: readonly HeldGroup[];
  onPick: (event: { nativeEvent: { id: string } }) => void;
}

const views = vi.hoisted(() => ({
  HeldMenuView: ({ children, fill, corner }: Readonly<HeldMenuProps>) => (
    <div data-part="lift" data-fill={fill} data-corner={corner}>
      {children}
    </div>
  ),
  HeldMenuItemsView: ({ groups, onPick }: Readonly<HeldMenuItemsProps>) =>
    groups[0]?.actions.map(({ id, label, symbol }) => (
      <button
        type="button"
        key={id}
        data-symbol={symbol}
        onClick={() => onPick({ nativeEvent: { id } })}
      >
        {label}
      </button>
    )),
}));

vi.mock('expo', () => ({
  requireNativeView: (_module: string, view: keyof typeof views) => views[view],
}));
vi.mock('@kromatv/ui/kit', () => ({ useTheme: () => ({ colors: { surface1: '#141417' } }) }));

const { HoldMenu } = await import('./hold-menu.component.ios');

afterEach(cleanup);

const archive = vi.fn();
const ENTRIES: HoldEntry[] = [
  { key: 'read', label: 'Mark as read', icon: 'mail', symbol: 'envelope.open', onSelect: vi.fn() },
  { key: 'archive', label: 'Archive', icon: 'archive', symbol: 'archivebox', onSelect: archive },
];

function hold() {
  const handed: Hold[] = [];
  const { container } = render(
    <HoldMenu name="Shogun" entries={ENTRIES} corner={14}>
      {(given) => {
        handed.push(given);
        return <span>Shogun, 3 episodes</span>;
      }}
    </HoldMenu>,
  );
  return { container, handed, press: () => act(() => handed.at(-1)?.onLongPress()) };
}

it('lifts on the ground of its list, and lists nothing until it is held', () => {
  const { container, handed } = hold();

  const lift = container.querySelector('[data-part="lift"]');
  expect(lift?.getAttribute('data-fill')).toBe('#141417');
  expect(lift?.getAttribute('data-corner')).toBe('14');
  expect(handed[0]).toMatchObject({ delayLongPress: 150, a11yActions: ENTRIES });
  expect(screen.queryAllByRole('button')).toEqual([]);
});

it('hands the system its entries once held, and runs the one picked', () => {
  const { press } = hold();

  press();
  fireEvent.click(screen.getByRole('button', { name: 'Archive' }));

  const symbols = screen.getAllByRole('button').map((entry) => entry.dataset.symbol);
  expect(symbols).toEqual(['envelope.open', 'archivebox']);
  expect(archive).toHaveBeenCalledOnce();
});
