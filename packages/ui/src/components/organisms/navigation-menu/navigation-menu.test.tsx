// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInputTestHost } from '#ui/testing-input';
import { NavigationMenu, type NavigationMenuRootProps } from './navigation-menu.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function Docs({
  onIntroduction,
  ...props
}: Readonly<Omit<NavigationMenuRootProps, 'children'> & { onIntroduction?: () => void }>) {
  return (
    <NavigationMenu.Root label="Documentation" {...props}>
      <NavigationMenu.Item value="getting-started">
        <NavigationMenu.Trigger>Getting started</NavigationMenu.Trigger>
        <NavigationMenu.Popup width="sm">
          <NavigationMenu.Link onPress={onIntroduction}>
            <NavigationMenu.Label>Introduction</NavigationMenu.Label>
            <NavigationMenu.Hint>Re-usable components built with Tailwind CSS.</NavigationMenu.Hint>
          </NavigationMenu.Link>
        </NavigationMenu.Popup>
      </NavigationMenu.Item>
      <NavigationMenu.Item value="with-icon">
        <NavigationMenu.Trigger>With Icon</NavigationMenu.Trigger>
        <NavigationMenu.Popup>
          <NavigationMenu.Link icon="circle-check">Done</NavigationMenu.Link>
        </NavigationMenu.Popup>
      </NavigationMenu.Item>
      <NavigationMenu.Item>
        <NavigationMenu.Link>Docs</NavigationMenu.Link>
      </NavigationMenu.Item>
    </NavigationMenu.Root>
  );
}

const trigger = (name: string) => screen.getByRole('button', { name });

function rest(on: HTMLElement) {
  fireEvent.mouseMove(document);
  fireEvent.pointerEnter(on);
}

describe('<NavigationMenu> under a pointer', () => {
  it('opens a panel on a press of its trigger, which says it is expanded', () => {
    render(<Docs />);

    fireEvent.click(trigger('Getting started'));

    expect(screen.getByRole('link', { name: 'Introduction' })).toBeDefined();
    expect(trigger('Getting started').getAttribute('aria-expanded')).toBe('true');
  });

  it('closes the panel on a second press of the trigger', () => {
    const onValueChange = vi.fn();
    render(<Docs onValueChange={onValueChange} />);
    fireEvent.click(trigger('Getting started'));
    clearPressGuard();

    fireEvent.click(trigger('Getting started'));

    expect(screen.queryByText('Introduction')).toBeNull();
    expect(onValueChange).toHaveBeenLastCalledWith(
      '',
      expect.objectContaining({ reason: 'toggle' }),
    );
  });

  it('moves the open panel to another trigger the pointer rests on', () => {
    const onValueChange = vi.fn();
    render(<Docs onValueChange={onValueChange} />);
    fireEvent.click(trigger('Getting started'));

    rest(trigger('With Icon'));

    expect(screen.queryByText('Introduction')).toBeNull();
    expect(screen.getByRole('link', { name: 'Done' })).toBeDefined();
    expect(onValueChange).toHaveBeenLastCalledWith(
      'with-icon',
      expect.objectContaining({ reason: 'hover' }),
    );
  });

  it('opens nothing on a pointer resting on a trigger while every panel is closed', () => {
    render(<Docs />);

    rest(trigger('With Icon'));

    expect(screen.queryByText('Done')).toBeNull();
  });

  it('runs a link of the panel and closes the panel', () => {
    const onIntroduction = vi.fn();
    const onValueChange = vi.fn();
    render(<Docs onIntroduction={onIntroduction} onValueChange={onValueChange} />);
    fireEvent.click(trigger('Getting started'));
    clearPressGuard();

    fireEvent.click(screen.getByRole('link', { name: 'Introduction' }));

    expect(onIntroduction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Introduction')).toBeNull();
    expect(onValueChange).toHaveBeenLastCalledWith('', expect.objectContaining({ reason: 'link' }));
  });

  it('closes on Escape and on a press outside, and says which', () => {
    const onValueChange = vi.fn();
    render(<Docs onValueChange={onValueChange} />);
    fireEvent.click(trigger('Getting started'));
    fireEvent.keyDown(screen.getByRole('link', { name: 'Introduction' }), { key: 'Escape' });
    clearPressGuard();
    fireEvent.click(trigger('Getting started'));

    fireEvent.pointerDown(document.body);

    expect(onValueChange.mock.calls.map(([, details]) => details.reason)).toEqual([
      'toggle',
      'escape',
      'toggle',
      'outside',
    ]);
  });

  it('draws a link on the bar itself, which opens nothing', () => {
    render(<Docs />);

    fireEvent.click(screen.getByRole('link', { name: 'Docs' }));

    expect(screen.queryAllByRole('button', { expanded: true })).toEqual([]);
  });

  it('follows the panel the Root is told is open', () => {
    render(<Docs value="with-icon" />);

    expect(screen.getByRole('link', { name: 'Done' })).toBeDefined();
  });

  it('refuses a part outside its Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<NavigationMenu.Item>{null}</NavigationMenu.Item>)).toThrow(
      '<NavigationMenu.Item> must be used inside <NavigationMenu.Root>',
    );
  });
});
