// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useOutsidePress } from './outside-press.hook';

function node(id?: string): HTMLElement {
  const element = document.createElement('div');
  if (id) {
    element.id = id;
  }
  document.body.append(element);
  return element;
}

function press(target: HTMLElement): void {
  target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
}

function listening(nested: ReadonlySet<string> = new Set()) {
  const anchor = node();
  const onOutside = vi.fn();
  const { result } = renderHook(() =>
    useOutsidePress({
      within: { current: anchor },
      listId: 'list',
      nested: { current: nested },
      onOutside,
    }),
  );
  return { anchor, onOutside, listens: result.current };
}

describe('useOutsidePress', () => {
  it('hears a press that lands on neither the popup nor its anchor', () => {
    const { onOutside, listens } = listening();

    press(node());

    expect(listens).toBe(true);
    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('leaves a press inside the popup alone', () => {
    const popup = node('list');
    const { onOutside } = listening();

    press(popup);

    expect(onOutside).not.toHaveBeenCalled();
  });

  it('leaves a press inside a popup opened from it alone', () => {
    const submenu = node('submenu');
    const { onOutside } = listening(new Set(['submenu']));

    press(submenu);

    expect(onOutside).not.toHaveBeenCalled();
  });

  it('leaves a press on the anchor alone', () => {
    const { anchor, onOutside } = listening();

    press(anchor);

    expect(onOutside).not.toHaveBeenCalled();
  });

  it('ignores a press whose target is no node', () => {
    const { onOutside } = listening();

    window.dispatchEvent(new Event('pointerdown'));

    expect(onOutside).not.toHaveBeenCalled();
  });

  it('says it is not listening without an anchor to measure from', () => {
    const onOutside = vi.fn();

    const { result } = renderHook(() =>
      useOutsidePress({ within: undefined, listId: 'list', onOutside }),
    );

    expect(result.current).toBe(false);
  });
});
