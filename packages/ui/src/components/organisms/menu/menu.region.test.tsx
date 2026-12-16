// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { createInputTestHost } from '#ui/testing-input';
import { Menu, type MenuSide } from './menu.component';

const { clearPressGuard, render } = createInputTestHost();

const noop = () => {};

afterEach(() => {
  cleanup();
  clearPressGuard();
  vi.useRealTimers();
});

function Page({ side, onReload = noop }: Readonly<{ side?: MenuSide; onReload?: () => void }>) {
  return (
    <Menu.Root label="Page">
      <Menu.Region side={side}>
        <Text>Right click here</Text>
      </Menu.Region>
      <Menu.Item onSelect={() => {}}>Back</Menu.Item>
      <Menu.Item onSelect={onReload}>Reload</Menu.Item>
    </Menu.Root>
  );
}

function rightClick(x: number, y: number) {
  fireEvent.contextMenu(screen.getByText('Right click here'), { clientX: x, clientY: y });
}

const popup = () => screen.getByRole('menu');

function key(kind: 'keydown' | 'keyup', name: string) {
  document.dispatchEvent(new KeyboardEvent(kind, { key: name, bubbles: true }));
}

function hold(name: string) {
  act(() => {
    key('keydown', name);
    vi.advanceTimersByTime(500);
    key('keyup', name);
  });
}

describe('<Menu.Region>', () => {
  it('opens the menu where the secondary button was pressed', () => {
    render(<Page />);

    rightClick(100, 200);

    expect(popup().style.left).toBe('100px');
    expect(popup().style.top).toBe('200px');
  });

  it('opens above the point on `top`, and before it on `start`', () => {
    render(<Page side="top" />);

    rightClick(600, 200);
    const above = popup().style.bottom;
    cleanup();
    render(<Page side="start" />);
    rightClick(600, 200);

    expect(above).toBe(`${window.innerHeight - 200}px`);
    expect(popup().style.left).toBe('416px');
  });

  it('takes the keys while it is open, and Enter fires the row they are on', () => {
    const onReload = vi.fn();
    render(<Page onReload={onReload} />);

    rightClick(100, 200);
    const region = screen.getByRole('button', { name: 'Right click here' });
    fireEvent.keyDown(region, { key: 'ArrowDown' });
    fireEvent.keyDown(region, { key: 'Enter' });

    expect(onReload).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens in a dialog when OK is held on a remote', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(
      <FocusScope>
        <Menu.Root label="Page">
          <Menu.Region>
            <Text>Silo</Text>
          </Menu.Region>
          <Menu.Item onSelect={() => {}}>Reload</Menu.Item>
        </Menu.Root>
      </FocusScope>,
    );
    act(() => key('keydown', 'ArrowDown'));

    hold('Enter');

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByLabelText('Reload')).toBeTruthy();
  });
});
