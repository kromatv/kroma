// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { snapshot } from '#ui/lib/inspect';
import { onScreen } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Menu, type MenuRootProps } from './menu.component';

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

function Position({
  onValueChange,
  ...root
}: Readonly<Omit<MenuRootProps, 'children'> & { onValueChange?: (next: string) => void }>) {
  return (
    <Menu.Root label="Panel" {...root}>
      <Menu.Trigger />
      <Menu.Group defaultValue="bottom" onValueChange={onValueChange}>
        <Menu.GroupLabel>Panel Position</Menu.GroupLabel>
        <Menu.Item value="top">Top</Menu.Item>
        <Menu.Item value="bottom">Bottom</Menu.Item>
        <Menu.Item value="right">Right</Menu.Item>
      </Menu.Group>
    </Menu.Root>
  );
}

function Appearance() {
  return (
    <Menu.Root label="View">
      <Menu.Trigger />
      <Menu.Group multiple defaultValue={['status']}>
        <Menu.Item value="status">Status Bar</Menu.Item>
        <Menu.Item value="activity" disabled>
          Activity Bar
        </Menu.Item>
        <Menu.Item value="panel">Panel</Menu.Item>
      </Menu.Group>
      <Menu.Separator />
      <Menu.Item onSelect={() => {}}>Reset</Menu.Item>
    </Menu.Root>
  );
}

const checked = (name: string) => screen.getByLabelText(name).getAttribute('aria-checked');

describe('a <Menu.Group> whose items carry a value', () => {
  it('announces its items as radios, the chosen one checked, named by its label', () => {
    render(<Position />);

    fireEvent.click(screen.getByLabelText('Panel'));

    expect(screen.getAllByRole('menuitemradio')).toHaveLength(3);
    expect(checked('Bottom')).toBe('true');
    expect(checked('Top')).toBe('false');
    expect(screen.getByRole('group', { name: 'Panel Position' })).toBeTruthy();
  });

  it('picks the row a press lands on, reports it and closes the menu', () => {
    const onValueChange = vi.fn();
    render(<Position onValueChange={onValueChange} />);

    fireEvent.click(screen.getByLabelText('Panel'));
    fireEvent.click(screen.getByText('Top'));

    expect(onValueChange).toHaveBeenCalledWith('top', expect.objectContaining({ reason: 'pick' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('still holds the pick when the menu opens again', () => {
    render(<Position />);
    const trigger = screen.getByLabelText('Panel');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByText('Right'));
    fireEvent.click(trigger);

    expect(checked('Right')).toBe('true');
    expect(checked('Bottom')).toBe('false');
  });

  it('toggles a checkbox under `multiple` and leaves the menu open', () => {
    render(<Appearance />);
    const trigger = screen.getByLabelText('View');

    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });

    expect(screen.getAllByRole('menuitemcheckbox')).toHaveLength(3);
    expect(checked('Panel')).toBe('true');
    expect(checked('Status Bar')).toBe('true');
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('keeps a plain row level with the choices beside it', () => {
    render(<Appearance />);

    fireEvent.click(screen.getByLabelText('View'));

    expect(screen.getByLabelText('Reset').childElementCount).toBe(
      screen.getByLabelText('Panel').childElementCount,
    );
  });

  it('toggles the focused checkbox under a D-pad', () => {
    render(
      <FocusScope>
        <Menu.Root label="View" defaultOpen>
          <Menu.Group multiple>
            <Menu.Item value="sidebar">Show Sidebar</Menu.Item>
          </Menu.Group>
        </Menu.Root>
      </FocusScope>,
    );
    clearPressGuard();

    press('Enter');

    expect(checked('Show Sidebar')).toBe('true');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('is listed to a developer tool while the menu is closed', () => {
    render(onScreen(<Position />));

    const rows = snapshot();

    expect(rows.map((row) => row.kind)).toEqual(['menu', 'menu-radio']);
    expect(rows[1]?.state).toEqual({ value: 'bottom' });
  });
});
