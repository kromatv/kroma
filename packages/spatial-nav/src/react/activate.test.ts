import { describe, expect, it, vi } from 'vitest';
import { row } from '../tree.fixture';
import { activate } from './activate';

function twoItems() {
  const { nav: navigator } = row(['a', 'b']);
  navigator.focus('a');
  return { navigator, requestFocus: vi.fn(), claimFocus: vi.fn() };
}

describe('activating an item from a screen reader', () => {
  it('selects the item the ring is on', () => {
    const host = twoItems();
    const onSelect = vi.fn();

    activate({ host, id: 'a' }, onSelect);

    expect(onSelect).toHaveBeenCalledOnce();
    expect(host.requestFocus).not.toHaveBeenCalled();
  });

  it('moves the ring to any other item, and selects nothing', () => {
    const host = twoItems();
    const onSelect = vi.fn();

    activate({ host, id: 'b' }, onSelect);

    expect(host.requestFocus).toHaveBeenCalledWith('b');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('does nothing on an item with nothing to select', () => {
    const host = twoItems();

    activate({ host, id: 'a' }, undefined);

    expect(host.requestFocus).not.toHaveBeenCalled();
  });
});
