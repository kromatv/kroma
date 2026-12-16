// @vitest-environment jsdom

import { act, cleanup, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { fireKeyboard, listenToKeyboard } from '#ui/lib/layout/keyboard-inset.fixture';
import { OverlayHost } from '#ui/lib/overlay/overlay-host.component';
import { createInputTestHost } from '#ui/testing-input';

import { Drawer } from './drawer.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const sheet = (name: string) => getComputedStyle(screen.getByLabelText(name));

const holder = (name: string) => {
  const frame = screen.getByLabelText(name).parentElement;
  return getComputedStyle(frame ?? document.body);
};

function Goal({ onClose }: Readonly<{ onClose: () => void }>) {
  return (
    <OverlayHost>
      <FocusScope>
        <Focusable label="Behind" autoFocus />
        <Drawer.Root open side="bottom" onClose={onClose} title="Move Goal">
          <Focusable label="Save" autoFocus />
        </Drawer.Root>
      </FocusScope>
    </OverlayHost>
  );
}

describe('a sheet on the bottom edge', () => {
  it('sits on the bottom edge across the whole width, ruled along its top', () => {
    render(
      <Drawer.Root open side="bottom" onClose={() => {}} title="Move Goal">
        <Text>Set your daily activity goal.</Text>
      </Drawer.Root>,
    );

    expect([holder('Move Goal').bottom, holder('Move Goal').left]).toEqual(['0px', '0px']);
    expect(holder('Move Goal').right).toBe('0px');
    expect(sheet('Move Goal').borderTopWidth).toBe('1px');
  });

  it('closes on Back', () => {
    const onClose = vi.fn();
    render(<Goal onClose={onClose} />);

    press('Escape');

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('a sheet under the keyboard', () => {
  it('rises until its footer clears the top of the keyboard', () => {
    const listeners = listenToKeyboard();
    render(
      <Drawer.Root open side="bottom" onClose={() => {}} title="Move Goal">
        <Text>Set your daily activity goal.</Text>
        <Drawer.Footer>
          <Text>Save</Text>
        </Drawer.Footer>
      </Drawer.Root>,
    );

    fireKeyboard(listeners, 'keyboardWillShow', 508);

    expect(sheet('Move Goal').paddingBottom).toBe('336px');
  });

  it('settles back onto the bottom edge as the keyboard closes', () => {
    const listeners = listenToKeyboard();
    render(
      <Drawer.Root open side="bottom" onClose={() => {}} title="Move Goal">
        <Text>Set your daily activity goal.</Text>
      </Drawer.Root>,
    );
    fireKeyboard(listeners, 'keyboardDidShow', 508);

    fireKeyboard(listeners, 'keyboardDidHide', 844);

    expect(sheet('Move Goal').paddingBottom).toBe('0px');
  });
});

describe('a sheet on the top edge', () => {
  it('hangs from the top edge, ruled along its bottom', () => {
    render(
      <Drawer.Root open side="top" onClose={() => {}} title="Edit profile">
        <Text>Pedro Duarte</Text>
      </Drawer.Root>,
    );

    expect(holder('Edit profile').top).toBe('0px');
    expect(sheet('Edit profile').borderBottomWidth).toBe('1px');
  });
});
