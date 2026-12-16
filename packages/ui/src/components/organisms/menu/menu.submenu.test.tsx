// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Menu } from './menu.component';

const { clearPressGuard, render } = createInputTestHost();

const noop = () => {};

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function Team({ onEmail = noop, open }: Readonly<{ onEmail?: () => void; open?: boolean }>) {
  return (
    <Menu.Root label="Account" defaultOpen={open}>
      <Menu.Trigger />
      <Menu.Item onSelect={() => {}}>Team</Menu.Item>
      <Menu.Submenu label="Invite users">
        <Menu.Item onSelect={onEmail}>Email</Menu.Item>
        <Menu.Item onSelect={() => {}}>Message</Menu.Item>
      </Menu.Submenu>
      <Menu.Item onSelect={() => {}}>New Team</Menu.Item>
    </Menu.Root>
  );
}

function openTeam() {
  const trigger = screen.getByLabelText('Account');
  fireEvent.click(trigger);
  return trigger;
}

const menus = () => screen.queryAllByRole('menu');

const inviteRow = () => screen.getByRole('menuitem', { name: 'Invite users' });

describe('a <Menu.Submenu> under a pointer', () => {
  it('opens beside its row on the arrow toward the end, on its first row', () => {
    const onEmail = vi.fn();
    render(<Team onEmail={onEmail} />);
    const trigger = openTeam();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    fireEvent.keyDown(trigger, { key: 'Enter' });

    expect(onEmail).toHaveBeenCalledTimes(1);
    expect(menus()).toHaveLength(0);
  });

  it('says it is expanded, and names the submenu row the keys are on', () => {
    render(<Team />);
    const trigger = openTeam();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });

    expect(menus()).toHaveLength(2);
    expect(inviteRow().getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-activedescendant')).toBe(
      screen.getByLabelText('Email').getAttribute('id'),
    );
  });

  it('closes one level on the arrow toward the start, and on Escape', () => {
    render(<Team />);
    const trigger = openTeam();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    fireEvent.keyDown(trigger, { key: 'ArrowLeft' });
    const afterArrow = menus().length;
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    fireEvent.keyDown(trigger, { key: 'Escape' });

    expect(afterArrow).toBe(1);
    expect(menus()).toHaveLength(1);
    expect(trigger.getAttribute('aria-activedescendant')).toBe(inviteRow().getAttribute('id'));
  });

  it('opens on hover and closes when the pointer moves to another row', () => {
    render(<Team />);
    openTeam();

    fireEvent.pointerEnter(inviteRow());
    const opened = menus().length;
    fireEvent.pointerEnter(screen.getByLabelText('New Team'));

    expect(opened).toBe(2);
    expect(menus()).toHaveLength(1);
  });

  it('opens on a press of its row, and a row inside fires', () => {
    const onEmail = vi.fn();
    render(<Team onEmail={onEmail} />);
    openTeam();

    fireEvent.click(inviteRow());
    fireEvent.click(screen.getByText('Email'));

    expect(onEmail).toHaveBeenCalledTimes(1);
  });
});

function dpad() {
  render(
    <FocusScope>
      <Team open />
    </FocusScope>,
  );
  clearPressGuard();
  press('ArrowDown');
  press('Enter');
}

describe('a <Menu.Submenu> under a D-pad', () => {
  it('takes the dialog over, titled with its label, on its first row', () => {
    dpad();

    expect(screen.getByRole('dialog').textContent).toContain('Invite users');
    expect(screen.queryByText('New Team')).toBeNull();
    expect(wearsRing(screen.getByLabelText('Email'))).toBe(true);
  });

  it('goes back a level on Back, onto the row that opened it', () => {
    dpad();

    press('Escape');

    expect(screen.getByLabelText('New Team')).toBeTruthy();
    expect(wearsRing(inviteRow())).toBe(true);
  });

  it('goes back a level from its Back row', () => {
    dpad();
    clearPressGuard();

    fireEvent.click(screen.getByLabelText('Back'));

    expect(screen.getByText('New Team')).toBeTruthy();
  });
});
