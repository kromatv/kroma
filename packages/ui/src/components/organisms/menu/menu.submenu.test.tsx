import { fireEvent, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { press } from '#ui/remote-keys.fixture';
import { createInputTestHost } from '#ui/testing-input';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { wearsRing } from '#ui/testing';
import { Menu } from './menu.component';
import { menuOf } from './menu-tree';
import { usePanelLevels } from './use-panel-levels.hook';

const { render } = createInputTestHost();

const noop = () => {};

function Team({
  onEmail = noop,
  open,
  alone = false,
}: Readonly<{ onEmail?: () => void; open?: boolean; alone?: boolean }>) {
  return (
    <Menu.Root label="Account" defaultOpen={open}>
      <Menu.Trigger />
      <Menu.Item onSelect={() => {}}>Team</Menu.Item>
      {alone ? null : (
        <Menu.Submenu label="Invite users">
          <Menu.Item onSelect={onEmail}>Email</Menu.Item>
          <Menu.Item onSelect={() => {}}>Message</Menu.Item>
        </Menu.Submenu>
      )}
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

  it('keeps the row the keys are on when the pointer comes back to the row it hangs off', () => {
    render(<Team />);
    const trigger = openTeam();
    fireEvent.pointerEnter(inviteRow());
    fireEvent.pointerEnter(screen.getByLabelText('Message'));

    fireEvent.pointerEnter(inviteRow());

    expect(trigger.getAttribute('aria-activedescendant')).toBe(
      screen.getByLabelText('Message').getAttribute('id'),
    );
  });

  it('stays closed under the arrow while it is disabled', () => {
    render(
      <Menu.Root label="Account">
        <Menu.Trigger />
        <Menu.Submenu label="Invite users" disabled>
          <Menu.Item onSelect={noop}>Email</Menu.Item>
        </Menu.Submenu>
      </Menu.Root>,
    );
    const trigger = openTeam();

    fireEvent.keyDown(trigger, { key: 'ArrowRight' });

    expect(menus()).toHaveLength(1);
  });

  it('closes when its row leaves the menu', () => {
    const { rerender } = render(<Team />);
    openTeam();
    fireEvent.pointerEnter(inviteRow());

    rerender(<Team alone />);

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

describe('the levels of a menu under a pointer', () => {
  it('have a row the keys are on where they are open, and none where they are not', () => {
    const { level } = menuOf(<Menu.Item onSelect={noop}>Team</Menu.Item>, 'Account');

    const { result } = renderHook(() => usePanelLevels(level));

    expect([0, 1].map(result.current.activeAt)).toEqual([0, -1]);
  });
});

const OnTv = (team: Readonly<{ alone?: boolean }>) => (
  <FocusScope>
    <Team open {...team} />
  </FocusScope>
);

function dpad() {
  const view = render(<OnTv />);
  press('ArrowDown');
  press('Enter');
  return view;
}

describe('a <Menu.Submenu> under a D-pad', () => {
  it('gives the dialog back to the menu when its row leaves it', () => {
    const { rerender } = dpad();

    rerender(<OnTv alone />);

    expect(screen.getByRole('dialog', { name: 'Account' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Email' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'New Team' })).toBeTruthy();
    expect(screen.queryByLabelText('Back')).toBeNull();
  });

  it('closes the menu on Back once its row has left it', () => {
    const { rerender } = dpad();
    rerender(<OnTv alone />);

    press('Escape');

    expect(screen.queryByRole('dialog')).toBeNull();
  });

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

    fireEvent.click(screen.getByLabelText('Back'));

    expect(screen.getByText('New Team')).toBeTruthy();
  });
});
