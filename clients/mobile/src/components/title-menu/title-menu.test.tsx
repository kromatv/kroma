// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuickAction, QuickActions } from './quick-actions.hook';

const haptics = vi.hoisted(() => ({ perform: vi.fn(() => Promise.resolve()) }));
const ran = vi.hoisted(() => vi.fn());

vi.mock('expo-haptics', () => ({
  performAndroidHapticsAsync: haptics.perform,
  AndroidHaptics: { Long_Press: 'long-press' },
}));
vi.mock('@gorhom/bottom-sheet', async () => {
  const { useImperativeHandle, useState } = await import('react');
  function BottomSheetModal({
    ref,
    children,
    onDismiss,
  }: Readonly<{
    ref: Ref<{ present(): void; dismiss(): void }>;
    children: ReactNode;
    onDismiss?: () => void;
  }>) {
    const [open, setOpen] = useState(false);
    useImperativeHandle(ref, () => ({
      present: () => setOpen(true),
      dismiss: () => {
        setOpen(false);
        onDismiss?.();
      },
    }));
    return open ? children : null;
  }
  return { BottomSheetModal };
});
vi.mock('#mobile/components/ui', () => ({
  SheetBody: ({ children }: Readonly<{ children: ReactNode }>) => children,
  SheetTitle: ({ children }: Readonly<{ children: ReactNode }>) => children,
  sheetChrome: () => ({}),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('expo-router', () => ({ useRouter: () => ({}) }));
vi.mock('#mobile/lib/reaction.hook', () => ({ useReaction: () => ({}) }));
vi.mock('#mobile/lib/my-list.hook', () => ({ useMyList: () => ({}) }));

const action = (id: string): QuickAction => ({
  id,
  label: `say ${id}`,
  icon: 'flag',
  symbol: 'flag',
  on: false,
  run: () => ran(id),
});

const ACTIONS: QuickActions = {
  name: 'Dune',
  lead: action('play'),
  rating: [action('not-for-me'), { ...action('like'), on: true }, action('love')],
  marks: [action('list'), action('watched')],
  report: action('report'),
};

vi.mock('./quick-actions.hook', () => ({ useQuickActions: () => ACTIONS }));

const { TitleMenu } = await import('./title-menu.component');

function holdable() {
  let hold: (() => void) | undefined;
  render(
    <TitleMenu title={{ kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' }}>
      {(onLongPress) => {
        hold = onLongPress;
        return <button type="button">Dune</button>;
      }}
    </TitleMenu>,
  );
  return () => act(() => hold?.());
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('a held tile where the system has no context menu', () => {
  it('hands the tile a long press, and shows nothing until it is held', () => {
    const hold = holdable();

    expect(hold).toBeTypeOf('function');
    expect(screen.queryByText('say play')).toBeNull();
  });

  it('buzzes and opens a drawer of the title, its actions in the menu order', () => {
    const hold = holdable();

    hold();

    expect(haptics.perform).toHaveBeenCalledWith('long-press');
    const rows = screen
      .getAllByRole('button')
      .map((row) => row.getAttribute('aria-label') ?? row.textContent);
    expect(rows).toEqual([
      'Dune',
      'say not-for-me',
      'say like',
      'say love',
      'say play',
      'say list',
      'say watched',
      'say report',
    ]);
  });

  it('closes the drawer, then runs the row chosen', () => {
    const hold = holdable();
    hold();

    fireEvent.click(screen.getByRole('button', { name: 'say list' }));

    expect(ran).toHaveBeenCalledWith('list');
    expect(screen.queryByText('say play')).toBeNull();
  });

  it('closes the drawer, then gives the reaction chosen', () => {
    const hold = holdable();
    hold();

    fireEvent.click(screen.getByRole('button', { name: 'say love' }));

    expect(ran).toHaveBeenCalledWith('love');
    expect(screen.queryByText('say play')).toBeNull();
  });
});
