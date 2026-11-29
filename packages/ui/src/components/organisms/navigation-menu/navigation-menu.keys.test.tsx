// @vitest-environment jsdom

import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { NavigationMenu, type NavigationMenuRootProps } from './navigation-menu.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function Docs(props: Readonly<Omit<NavigationMenuRootProps, 'children'>>) {
  return (
    <NavigationMenu.Root label="Documentation" {...props}>
      <NavigationMenu.Item value="getting-started">
        <NavigationMenu.Trigger>Getting started</NavigationMenu.Trigger>
        <NavigationMenu.Popup>
          <NavigationMenu.Link>Introduction</NavigationMenu.Link>
          <NavigationMenu.Link>Installation</NavigationMenu.Link>
        </NavigationMenu.Popup>
      </NavigationMenu.Item>
      <NavigationMenu.Item value="components">
        <NavigationMenu.Trigger>Components</NavigationMenu.Trigger>
        <NavigationMenu.Popup>
          <NavigationMenu.Link>Tabs</NavigationMenu.Link>
        </NavigationMenu.Popup>
      </NavigationMenu.Item>
    </NavigationMenu.Root>
  );
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const lit = (name: string) => wearsRing(screen.queryByLabelText(name));

describe('a navigation menu under a remote', () => {
  it('opens the panel on Down and puts the ring on its first link', () => {
    render(onScreen(<Docs />, { remote: true }));
    press('ArrowRight');

    press('ArrowDown');

    expect(lit('Introduction')).toBe(true);
  });

  it('opens the panel on OK as well', () => {
    render(onScreen(<Docs />, { remote: true }));
    press('ArrowRight');

    press('Enter');

    expect(lit('Introduction')).toBe(true);
  });

  it('walks the links of the open panel with Down', () => {
    render(onScreen(<Docs />, { remote: true }));
    press('ArrowRight');
    press('ArrowDown');

    press('ArrowDown');

    expect(lit('Installation')).toBe(true);
  });

  it('moves along the bar with Right and opens nothing', () => {
    render(onScreen(<Docs />, { remote: true }));
    press('ArrowRight');

    press('ArrowRight');

    expect(lit('Components')).toBe(true);
    expect(screen.queryByLabelText('Introduction')).toBeNull();
  });

  it('closes on Back and gives the ring back to its trigger', () => {
    const onValueChange = vi.fn();
    render(onScreen(<Docs onValueChange={onValueChange} />, { remote: true }));
    press('ArrowRight');
    press('ArrowDown');

    press('Backspace');

    expect(screen.queryByLabelText('Introduction')).toBeNull();
    expect(lit('Getting started')).toBe(true);
    expect(onValueChange).toHaveBeenLastCalledWith('', expect.objectContaining({ reason: 'back' }));
  });

  it('runs a link on OK and closes its panel', () => {
    const onPress = vi.fn();
    render(
      onScreen(
        <NavigationMenu.Root>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>List</NavigationMenu.Trigger>
            <NavigationMenu.Popup>
              <NavigationMenu.Link onPress={onPress}>Blog</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.Root>,
        { remote: true },
      ),
    );
    press('ArrowDown');
    press('ArrowDown');
    clearPressGuard();

    press('Enter');

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Blog')).toBeNull();
  });
});
