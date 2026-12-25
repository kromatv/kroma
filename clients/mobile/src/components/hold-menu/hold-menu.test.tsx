// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Hold, HoldEntry } from './hold-menu-props';

interface SheetProps {
  ref: Ref<{ present(): void; dismiss(then?: () => void): void }>;
  children: ReactNode;
  onDismiss?: () => void;
}

const haptics = vi.hoisted(() => ({ perform: vi.fn(() => Promise.reject(new Error('no motor'))) }));

vi.mock('expo-haptics', () => ({
  performAndroidHapticsAsync: haptics.perform,
  AndroidHaptics: { Long_Press: 'long-press' },
}));
vi.mock('#mobile/components/secondary-actions.component', () => ({ RoundAction: () => null }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/components/ui', async () => {
  const { Fragment, useImperativeHandle, useState } = await import('react');
  function SheetModal({ ref, children, onDismiss }: Readonly<SheetProps>) {
    const [open, setOpen] = useState(false);
    useImperativeHandle(ref, () => ({
      present: () => setOpen(true),
      dismiss: (then) => {
        onDismiss?.();
        then?.();
      },
    }));
    return open ? children : null;
  }
  return { SheetModal, SheetBody: Fragment, SheetTitle: Fragment };
});

const { HoldMenu } = await import('./hold-menu.component');

afterEach(cleanup);

it('buzzes and opens a sheet of its entries, which closes before one runs', () => {
  const onSelect = vi.fn();
  const entries: HoldEntry[] = [
    { key: 'archive', label: 'Archive', icon: 'archive', symbol: 'archivebox', onSelect },
  ];
  const handed: Hold[] = [];
  render(
    <HoldMenu name="Shogun, 3 episodes" entries={entries} corner={14}>
      {(hold) => {
        handed.push(hold);
        return null;
      }}
    </HoldMenu>,
  );
  const atRest = screen.queryByText('Shogun, 3 episodes');

  act(() => handed.at(-1)?.onLongPress());
  const held = screen.queryByText('Shogun, 3 episodes');
  fireEvent.click(screen.getByRole('button', { name: 'Archive' }));

  expect([atRest, held === null]).toEqual([null, false]);
  expect(handed[0]?.a11yActions).toEqual(entries);
  expect(haptics.perform).toHaveBeenCalledWith('long-press');
  expect(onSelect).toHaveBeenCalledOnce();
  expect(screen.queryByText('Shogun, 3 episodes')).toBeNull();
});
