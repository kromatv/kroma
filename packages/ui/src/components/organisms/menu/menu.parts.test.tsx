// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Kbd } from '#ui/components/atoms/kbd';
import { Text } from '#ui/components/atoms/text';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { createInputTestHost } from '#ui/testing-input';
import { Menu } from './menu.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

describe('the faces of a <Menu> row', () => {
  it('draws a <Menu.Trailing> at the row end and leaves it out of the label', () => {
    const onBilling = vi.fn();
    render(
      <Menu.Root label="Account">
        <Menu.Trigger />
        <Menu.Item onSelect={() => {}}>
          Profile
          <Menu.Trailing>
            <Kbd icon="command" />
            <Kbd>P</Kbd>
          </Menu.Trailing>
        </Menu.Item>
        <Menu.Item onSelect={onBilling}>
          Billing
          <Menu.Trailing>
            <Kbd>B</Kbd>
          </Menu.Trailing>
        </Menu.Item>
      </Menu.Root>,
    );
    const trigger = screen.getByLabelText('Account');

    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'b' });
    fireEvent.keyDown(trigger, { key: 'Enter' });

    expect(onBilling).toHaveBeenCalledTimes(1);
  });

  it('leaves the shortcut out of the dialog a D-pad drives', () => {
    render(
      <FocusScope>
        <Menu.Root label="Account" defaultOpen>
          <Menu.Item onSelect={() => {}}>
            Settings
            <Menu.Trailing>
              <Kbd>K</Kbd>
            </Menu.Trailing>
          </Menu.Item>
        </Menu.Root>
      </FocusScope>,
    );

    expect(screen.getByLabelText('Settings').textContent).toBe('Settings');
  });

  it('names the row by its words and draws its caps after them', () => {
    render(
      <Menu.Root label="Account">
        <Menu.Trigger />
        <Menu.Item onSelect={() => {}}>
          Settings{' '}
          <Menu.Trailing>
            <Kbd>S</Kbd>
          </Menu.Trailing>
        </Menu.Item>
      </Menu.Root>,
    );

    fireEvent.click(screen.getByLabelText('Account'));

    expect(screen.getByRole('menuitem').getAttribute('aria-label')).toBe('Settings');
    expect(screen.getByRole('menuitem').textContent).toBe('SettingsS');
  });

  it('leaves the indicator of a composed row to where the row writes it', () => {
    render(
      <Menu.Root label="Theme">
        <Menu.Trigger />
        <Menu.Group defaultValue="dark">
          <Menu.Item value="dark" label="Dark">
            <Text>Dark</Text>
            <Menu.Indicator />
          </Menu.Item>
          <Menu.Item value="light" label="Light">
            <Text>Light</Text>
          </Menu.Item>
        </Menu.Group>
      </Menu.Root>,
    );

    fireEvent.click(screen.getByLabelText('Theme'));

    expect(screen.getByLabelText('Dark').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByLabelText('Dark').childElementCount).toBe(
      screen.getByLabelText('Light').childElementCount + 1,
    );
  });

  it('draws nothing for an indicator outside a row that holds a choice', () => {
    render(
      <Menu.Root label="Theme" defaultOpen>
        <Menu.Trigger />
        <Menu.Item label="Plain" onSelect={() => {}}>
          <Text>Plain</Text>
          <Menu.Indicator />
        </Menu.Item>
      </Menu.Root>,
    );

    expect(screen.getByLabelText('Plain').textContent).toBe('Plain');
  });

  it('refuses a group outside a Root', () => {
    expect(() => render(<Menu.Group>{null}</Menu.Group>)).toThrow(
      '<Menu.Group> must be a direct child of <Menu.Root>',
    );
  });
});
