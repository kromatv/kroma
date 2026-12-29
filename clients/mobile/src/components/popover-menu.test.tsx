import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { PopoverMenu } = await import('./popover-menu.component');

const ANCHOR = { x: 20, y: 100, width: 80, height: 40 };

function open() {
  const onPress = vi.fn();
  const onClose = vi.fn();
  const items = [
    { key: '1', label: 'Season 1', active: true, onPress: vi.fn() },
    { key: '2', label: 'Season 2', onPress },
  ];
  render(<PopoverMenu visible anchor={ANCHOR} items={items} onClose={onClose} />);
  return { onPress, onClose };
}

describe('a menu opened from a chip', () => {
  it('lists its choices as the items of a menu, and closes on the one pressed', () => {
    const { onPress, onClose } = open();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Season 2' }));

    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    expect(onPress).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('names the page behind it as the way out', () => {
    const { onPress, onClose } = open();

    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onPress).not.toHaveBeenCalled();
  });
});
