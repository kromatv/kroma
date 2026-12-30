import { fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { activeTheme } from '#ui/core';
import { press } from '#ui/remote-keys.fixture';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';

import { FocusScope } from '#ui/lib/focus/focus-scope.component';

import { Menu } from './menu.component';

const { render } = createInputTestHost();

// A row's ring is painted, so it is a class.
function ringed(row: HTMLElement) {
  return getComputedStyle(row).outlineWidth === `${activeTheme().ring.focusInside.outlineWidth}px`;
}

function Actions({
  onRename = () => {},
  onRemove = () => {},
  onOpenChange,
}: Readonly<{
  onRename?: () => void;
  onRemove?: () => void;
  onOpenChange?: (open: boolean, details: { reason: string }) => void;
}>) {
  return (
    <Menu.Root label="Row actions" onOpenChange={onOpenChange}>
      <Menu.Trigger />
      <Menu.Item icon="pencil" onSelect={onRename}>
        Renommer
      </Menu.Item>
      <Menu.Separator />
      <Menu.Item icon="trash" tone="danger" onSelect={onRemove}>
        Supprimer
      </Menu.Item>
    </Menu.Root>
  );
}

describe('<Menu>', () => {
  it('names the trigger from the Root and opens an aria menu', () => {
    render(<Actions />);
    const trigger = screen.getByLabelText('Row actions');
    fireEvent.click(trigger);
    const panel = screen.getByRole('menu');
    expect(trigger.getAttribute('aria-controls')).toBe(panel.getAttribute('id'));
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
  });

  it('fires the item the keyboard lands on, and closes first', () => {
    const order: string[] = [];
    render(
      <Actions
        onRemove={() => order.push('select')}
        onOpenChange={(open, details) => order.push(`${open}:${details.reason}`)}
      />,
    );
    const trigger = screen.getByLabelText('Row actions');
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(order).toEqual(['true:trigger', 'false:select', 'select']);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('shows a header above the items, and the keys pass over it', () => {
    const onRemove = vi.fn();
    render(
      <Menu.Root label="Account">
        <Menu.Trigger />
        <Menu.Header>
          <Text>ada</Text>
        </Menu.Header>
        <Menu.Item onSelect={() => {}}>Profile</Menu.Item>
        <Menu.Item onSelect={onRemove}>Sign out</Menu.Item>
      </Menu.Root>,
    );
    const trigger = screen.getByLabelText('Account');
    fireEvent.click(trigger);
    expect(screen.getByRole('menu').textContent).toContain('ada');
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('fires the item a pointer presses', () => {
    const onRename = vi.fn();
    render(<Actions onRename={onRename} />);
    fireEvent.click(screen.getByLabelText('Row actions'));
    fireEvent.click(screen.getByText('Renommer'));
    expect(onRename).toHaveBeenCalledTimes(1);
  });

  it('reports Escape and a press outside with their reasons', () => {
    const onOpenChange = vi.fn();
    render(<Actions onOpenChange={onOpenChange} />);
    const trigger = screen.getByLabelText('Row actions');
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'escape' }),
    );

    fireEvent.click(trigger);
    fireEvent.click(screen.getByLabelText('Close'));
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'outside' }),
    );
  });

  it('opens in a dialog under a D-pad, and Back says so', () => {
    const onOpenChange = vi.fn();
    render(
      <FocusScope>
        <Menu.Root label="Row actions" defaultOpen onOpenChange={onOpenChange}>
          <Menu.Trigger />
          <Menu.Item onSelect={() => {}}>Renommer</Menu.Item>
          <Menu.Separator />
          <Menu.Item tone="danger" onSelect={() => {}}>
            Supprimer
          </Menu.Item>
        </Menu.Root>
      </FocusScope>,
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'back' }),
    );
  });

  it('fires the dialog row a press lands on, and closes first there too', () => {
    const order: string[] = [];
    render(
      <FocusScope>
        <Menu.Root
          label="Row actions"
          defaultOpen
          onOpenChange={(open, details) => order.push(`${open}:${details.reason}`)}
        >
          <Menu.Trigger />
          <Menu.Separator />
          <Menu.Item onSelect={() => order.push('select')}>Renommer</Menu.Item>
        </Menu.Root>
      </FocusScope>,
    );
    fireEvent.click(screen.getByText('Renommer'));
    expect(order).toEqual(['false:select', 'select']);
  });

  it('moves the active row under the pointer, so Enter fires what the mouse is on', () => {
    const onRemove = vi.fn();
    render(<Actions onRemove={onRemove} />);
    const trigger = screen.getByLabelText('Row actions');
    fireEvent.click(trigger);
    fireEvent.pointerEnter(screen.getByLabelText('Supprimer'));
    expect(trigger.getAttribute('aria-activedescendant')).toBe(
      screen.getByLabelText('Supprimer').getAttribute('id'),
    );
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('rings the row the keys are on, and leaves the pointer its wash', () => {
    render(<Actions />);
    const trigger = screen.getByLabelText('Row actions');
    fireEvent.click(trigger);

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(ringed(screen.getByLabelText('Supprimer'))).toBe(true);
    expect(ringed(screen.getByLabelText('Renommer'))).toBe(false);

    fireEvent.mouseMove(document);
    fireEvent.pointerEnter(screen.getByLabelText('Renommer'));
    expect(ringed(screen.getByLabelText('Renommer'))).toBe(false);
  });

  it('types ahead to the row a printable key names', () => {
    const onRemove = vi.fn();
    render(<Actions onRemove={onRemove} />);
    const trigger = screen.getByLabelText('Row actions');
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 's' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('reads a number child as the label, and leaves a written row alone', () => {
    render(
      <Menu.Root label="Piste">
        <Menu.Trigger />
        <Menu.Item onSelect={() => {}}>{1080}</Menu.Item>
        <Menu.Item label="Profil" onSelect={() => {}}>
          <Text>Max · 4K</Text>
        </Menu.Item>
      </Menu.Root>,
    );
    fireEvent.click(screen.getByLabelText('Piste'));
    expect(screen.getByLabelText('1080').textContent).toBe('1080');
    expect(screen.getByLabelText('Profil').textContent).toBe('Max · 4K');
  });

  it('leaves a composed row named by its own words rather than by nothing', () => {
    render(
      <Menu.Root label="Piste">
        <Menu.Trigger />
        <Menu.Item onSelect={() => {}}>
          <Text>Max · 4K</Text>
        </Menu.Item>
      </Menu.Root>,
    );
    fireEvent.click(screen.getByLabelText('Piste'));
    const row = screen.getByRole('menuitem');
    expect(row.getAttribute('aria-label')).toBeNull();
    expect(row.textContent).toBe('Max · 4K');
  });

  it('takes a trigger the caller owns, through render', () => {
    render(
      <Menu.Root label="Account">
        <Menu.Trigger
          render={(bind) => (
            <button type="button" ref={bind.ref as never} onClick={bind.onPress}>
              Max
            </button>
          )}
        />
        <Menu.Item onSelect={() => {}}>Se deconnecter</Menu.Item>
      </Menu.Root>,
    );
    fireEvent.click(screen.getByText('Max'));
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('refuses an item that is not a direct child of the Root', () => {
    expect(() => render(<Menu.Item onSelect={() => {}}>Renommer</Menu.Item>)).toThrow(
      '<Menu.Item> must be a direct child of <Menu.Root>',
    );
  });

  it('refuses a trigger outside a Root', () => {
    expect(() => render(<Menu.Trigger />)).toThrow(
      '<Menu.Trigger> must be used inside <Menu.Root>',
    );
  });
});

function Account({ onNavigate }: Readonly<{ onNavigate?: () => void }>) {
  return (
    <Menu.Root label="Account">
      <Menu.Trigger />
      <Menu.Item icon="user-circle" asChild>
        <Anchor to="/account" onNavigate={onNavigate}>
          Mon compte
        </Anchor>
      </Menu.Item>
    </Menu.Root>
  );
}

function Anchor({ to, onNavigate, onClick, ...host }: Readonly<Record<string, unknown>>) {
  const click = (event: { preventDefault: () => void }) => {
    (onClick as ((event: unknown) => void) | undefined)?.(event);
    event.preventDefault();
    (onNavigate as (() => void) | undefined)?.();
  };
  return <View {...host} {...({ href: to, onClick: click } as object)} />;
}

describe('a Menu.Item that delegates its host to a link', () => {
  it('renders the row as an anchor that still announces as a menu item', () => {
    render(<Account />);

    fireEvent.click(screen.getByLabelText('Account'));

    expect(screen.getByRole('menuitem').tagName).toBe('A');
    expect(screen.getByRole('menuitem').getAttribute('href')).toBe('/account');
  });

  it('takes its name from the words the element was written around', () => {
    render(<Account />);

    fireEvent.click(screen.getByLabelText('Account'));

    expect(screen.getByRole('menuitem').getAttribute('aria-label')).toBe('Mon compte');
  });

  it('closes the menu when the link is pressed, leaving the link to navigate', () => {
    const onNavigate = vi.fn();
    render(<Account onNavigate={onNavigate} />);

    fireEvent.click(screen.getByLabelText('Account'));
    fireEvent.click(screen.getByRole('menuitem'));

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('presses the link for the keyboard, which cannot reach it', () => {
    const onNavigate = vi.fn();
    render(<Account onNavigate={onNavigate} />);
    const trigger = screen.getByLabelText('Account');

    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'Enter' });

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('says that a held row cannot be pressed, and does not answer a press', () => {
    const onSelect = vi.fn();
    render(
      <Menu.Root label="Account">
        <Menu.Trigger />
        <Menu.Item label="Rename" disabled onSelect={onSelect} />
        <Menu.Item label="Leave" onSelect={onSelect} />
      </Menu.Root>,
    );

    fireEvent.click(screen.getByLabelText('Account'));
    const [held, open] = screen.getAllByRole('menuitem');
    fireEvent.click(screen.getByLabelText('Rename'));

    expect(held?.getAttribute('aria-disabled')).toBe('true');
    expect(open?.getAttribute('aria-disabled')).not.toBe('true');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders no link at all for a disabled row', () => {
    render(
      <Menu.Root label="Account">
        <Menu.Trigger />
        <Menu.Item icon="user-circle" disabled asChild>
          <Anchor to="/account">Mon compte</Anchor>
        </Menu.Item>
      </Menu.Root>,
    );

    fireEvent.click(screen.getByLabelText('Account'));

    expect(screen.getByRole('menu').querySelector('a')).toBeNull();
    expect(screen.getByRole('menuitem').textContent).toBe('Mon compte');
  });
});

function MoreActions({ trailer }: Readonly<{ trailer: boolean }>) {
  return (
    <FocusScope>
      <Menu.Root label="More actions" defaultOpen presentation="dialog">
        <Menu.Trigger />
        {trailer ? <Menu.Item key="trailer">Trailer</Menu.Item> : null}
        <Menu.Item key="seen">Mark as watched</Menu.Item>
        <Menu.Item key="report">Report a problem</Menu.Item>
      </Menu.Root>
    </FocusScope>
  );
}

describe('<Menu> under a remote', () => {
  it('walks up to a row that came above the one it is on after the menu opened', () => {
    const view = render(<MoreActions trailer={false} />);
    view.rerender(<MoreActions trailer />);

    press('ArrowUp');

    expect(wearsRing(screen.getByRole('menuitem', { name: 'Trailer' }))).toBe(true);
  });
});
