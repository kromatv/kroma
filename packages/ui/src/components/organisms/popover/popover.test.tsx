// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from '#ui/components/atoms/icon-button';
import { TextField } from '#ui/components/atoms/text-field';
import { Select } from '#ui/components/organisms/select';
import { declared } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Popover, type PopoverRootProps } from './popover.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function Dimensions(props: Readonly<Omit<PopoverRootProps, 'children'>>) {
  return (
    <Popover.Root {...props}>
      <Popover.Trigger variant="outline" label="Open popover" />
      <Popover.Popup align="start">
        <Popover.Header>
          <Popover.Title>Dimensions</Popover.Title>
          <Popover.Subtitle>Set the dimensions for the layer.</Popover.Subtitle>
        </Popover.Header>
        <TextField label="Width" defaultValue="100%" physicalKeyboard />
      </Popover.Popup>
    </Popover.Root>
  );
}

function trigger() {
  return screen.getByRole('button', { name: 'Open popover' });
}

describe('<Popover> under a pointer', () => {
  it('opens a dialog named by its title and described by its subtitle', () => {
    render(<Dimensions />);

    fireEvent.click(trigger());

    const popup = screen.getByRole('dialog', { name: 'Dimensions' });
    expect(popup.getAttribute('aria-describedby')).toBe(
      screen.getByText('Set the dimensions for the layer.').id,
    );
  });

  it('takes its name from the Root label when one is given', () => {
    render(<Dimensions label="Layer size" />);

    fireEvent.click(trigger());

    expect(screen.getByRole('dialog', { name: 'Layer size' })).toBeTruthy();
  });

  it('moves the focus onto the first control it holds', () => {
    render(<Dimensions />);

    fireEvent.click(trigger());

    expect(document.activeElement).toBe(screen.getByLabelText('Width'));
  });

  it('says the trigger is expanded while it is open', () => {
    render(<Dimensions />);

    fireEvent.click(trigger());

    expect(trigger().getAttribute('aria-expanded')).toBe('true');
  });

  it('closes on Escape and gives the focus back to the trigger', () => {
    const onOpenChange = vi.fn();
    render(<Dimensions onOpenChange={onOpenChange} />);
    trigger().focus();
    fireEvent.click(trigger());

    fireEvent.keyDown(screen.getByLabelText('Width'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'escape' }),
    );
    expect(document.activeElement).toBe(trigger());
  });

  it('closes on a press outside, and says so', () => {
    const onOpenChange = vi.fn();
    render(<Dimensions onOpenChange={onOpenChange} />);
    fireEvent.click(trigger());

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'outside' }),
    );
  });

  it('stays open on a press inside it', () => {
    render(<Dimensions />);
    fireEvent.click(trigger());

    fireEvent.pointerDown(screen.getByText('Dimensions'));

    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('stays open while an option of a select it holds is picked', () => {
    const onValueChange = vi.fn();
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger label="Open popover" />
        <Popover.Popup>
          <Select.Root label="Unit" onValueChange={onValueChange}>
            <Select.Trigger />
            <Select.Item value="px">Pixels</Select.Item>
            <Select.Item value="pt">Points</Select.Item>
          </Select.Root>
        </Popover.Popup>
      </Popover.Root>,
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Unit' }));
    const points = screen.getByRole('option', { name: 'Points' });

    fireEvent.pointerDown(points);
    fireEvent.click(points);

    expect(onValueChange).toHaveBeenCalledWith('pt', expect.anything());
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('closes on a second press of the trigger', () => {
    const onOpenChange = vi.fn();
    render(<Dimensions onOpenChange={onOpenChange} />);
    fireEvent.click(trigger());

    fireEvent.pointerDown(trigger());
    fireEvent.click(trigger());

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'toggle' }),
    );
  });
});

describe('the width of a <Popover.Popup>', () => {
  it('takes the narrowest step that holds a width given in px, with its padding', () => {
    render(
      <Popover.Root defaultOpen presentation="panel">
        <Popover.Trigger label="Open popover" />
        <Popover.Popup width={350}>
          <Popover.Title>Dimensions</Popover.Title>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(declared(screen.getByRole('dialog'), 'width')).toBe('440px');
  });
});

describe('the open state of a <Popover>', () => {
  it('asks a controlled caller and waits for the prop to open', () => {
    const onOpenChange = vi.fn();
    render(<Dimensions open={false} onOpenChange={onOpenChange} />);

    fireEvent.click(trigger());

    expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: 'toggle' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens on its own from defaultOpen', () => {
    render(<Dimensions defaultOpen />);

    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('a <Popover.Trigger> handed to a control of your own', () => {
  it('opens the popup from that control and marks it expanded', () => {
    render(
      <Popover.Root>
        <Popover.Trigger asChild>
          <IconButton icon="settings" label="Layer settings" />
        </Popover.Trigger>
        <Popover.Popup>
          <Popover.Title>Dimensions</Popover.Title>
        </Popover.Popup>
      </Popover.Root>,
    );
    const own = screen.getByRole('button', { name: 'Layer settings' });

    act(() => {
      fireEvent.click(own);
    });

    expect(screen.getByRole('dialog', { name: 'Dimensions' })).toBeTruthy();
    expect(own.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('a part of a <Popover>', () => {
  it('refuses to render outside a Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Popover.Title>Dimensions</Popover.Title>)).toThrow(
      '<Popover.Title> must be used inside <Popover.Root>',
    );
  });
});
