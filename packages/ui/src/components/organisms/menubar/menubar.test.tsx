// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Menu } from '#ui/components/organisms/menu';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { createInputTestHost } from '#ui/testing-input';
import { Menubar } from './menubar.component';
import { barStep } from './menubar-keys';

const { clearPressGuard, render } = createInputTestHost();

const noop = () => {};

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function Bar({ onCopy = noop }: Readonly<{ onCopy?: () => void }>) {
  return (
    <Menubar.Root label="Browser">
      <Menubar.Menu>
        <Menubar.Trigger>File</Menubar.Trigger>
        <Menu.Item onSelect={() => {}}>New Tab</Menu.Item>
        <Menu.Submenu label="Share">
          <Menu.Item onSelect={() => {}}>Email link</Menu.Item>
        </Menu.Submenu>
      </Menubar.Menu>
      <Menubar.Menu>
        <Menubar.Trigger>Edit</Menubar.Trigger>
        <Menu.Item onSelect={() => {}}>Undo</Menu.Item>
        <Menu.Item onSelect={onCopy}>Copy</Menu.Item>
      </Menubar.Menu>
      <Menubar.Menu>
        <Menubar.Trigger>View</Menubar.Trigger>
        <Menu.Item onSelect={() => {}}>Reload</Menu.Item>
      </Menubar.Menu>
    </Menubar.Root>
  );
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const trigger = (name: string) => screen.getByRole('menuitem', { name });

const openMenu = () => screen.getByRole('menu').getAttribute('aria-label');

describe('<Menubar>', () => {
  it('is a menubar of triggers, each named by its words', () => {
    render(<Bar />);

    expect(screen.getByRole('menubar', { name: 'Browser' })).toBeTruthy();
    expect(screen.getAllByRole('menuitem').map((each) => each.textContent)).toEqual([
      'File',
      'Edit',
      'View',
    ]);
  });

  it('opens the menu under a trigger, and names it by the trigger', () => {
    render(<Bar />);

    fireEvent.click(trigger('File'));

    expect(openMenu()).toBe('File');
    expect(trigger('File').getAttribute('aria-expanded')).toBe('true');
  });

  it('moves from menu to menu on the arrows once one is open, wrapping at the ends', () => {
    render(<Bar />);
    fireEvent.click(trigger('File'));

    fireEvent.keyDown(trigger('File'), { key: 'ArrowRight' });
    const next = openMenu();
    fireEvent.keyDown(trigger('Edit'), { key: 'ArrowLeft' });
    fireEvent.keyDown(trigger('File'), { key: 'ArrowLeft' });

    expect(next).toBe('Edit');
    expect(openMenu()).toBe('View');
    expect(screen.getAllByRole('menu')).toHaveLength(1);
  });

  it('opens a submenu on the arrow before it moves to the next menu', () => {
    render(<Bar />);
    fireEvent.click(trigger('File'));

    fireEvent.keyDown(trigger('File'), { key: 'ArrowDown' });
    fireEvent.keyDown(trigger('File'), { key: 'ArrowRight' });

    expect(screen.getAllByRole('menu')).toHaveLength(2);
    expect(trigger('File').getAttribute('aria-expanded')).toBe('true');
  });

  it('walks the triggers on the arrows while every menu is closed, and opens on Down', () => {
    const onCopy = vi.fn();
    render(<Bar onCopy={onCopy} />);

    act(() => trigger('File').focus());
    fireEvent.keyDown(trigger('File'), { key: 'ArrowRight' });
    const focused = document.activeElement;
    fireEvent.keyDown(trigger('Edit'), { key: 'ArrowDown' });
    fireEvent.keyDown(trigger('Edit'), { key: 'ArrowDown' });
    fireEvent.keyDown(trigger('Edit'), { key: 'Enter' });

    expect(focused).toBe(trigger('Edit'));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it('opens the focused menu in a dialog on OK under a D-pad', () => {
    render(
      <FocusScope>
        <Bar />
      </FocusScope>,
    );
    press('ArrowRight');
    press('ArrowRight');

    press('Enter');

    expect(screen.getByRole('dialog').textContent).toContain('Undo');
  });

  it('leaves the arrows to the D-pad inside a focus scope', () => {
    render(
      <FocusScope>
        <Bar />
      </FocusScope>,
    );

    fireEvent.keyDown(trigger('File'), { key: 'ArrowDown' });

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('barStep', () => {
  it('follows the reading direction and wraps', () => {
    expect(barStep('ArrowRight', { index: 2, count: 3, direction: 'ltr' })).toBe(0);
    expect(barStep('ArrowRight', { index: 0, count: 3, direction: 'rtl' })).toBe(2);
    expect(barStep('End', { index: 0, count: 3, direction: 'ltr' })).toBe(2);
    expect(barStep('Tab', { index: 0, count: 3, direction: 'ltr' })).toBeNull();
  });
});
