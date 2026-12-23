// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { createRef } from 'react';
import type { TextInput } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { breakpoint } from '#ui/core/tokens';
import { declared } from '#ui/testing';
import { createStyleTestHost } from '#ui/testing-style';
import { InputGroup } from './input-group.component';

const styleHost = createStyleTestHost();
const { render, pinDesignWidth } = styleHost;

afterEach(() => {
  cleanup();
  pinDesignWidth();
});

function positionOf(text: string): number {
  const group = screen.getByRole('group');
  const found = [...group.querySelectorAll('*')].findIndex((node) => node.textContent === text);
  return found;
}

function pulls(label: string): number[] {
  const button = screen.getByLabelText(label);
  return ['margin-left', 'margin-right'].map((side) =>
    Number.parseInt(declared(button, side) ?? '', 10),
  );
}

describe('<InputGroup>', () => {
  it('names the whole assembly, not the entry inside it', () => {
    render(
      <InputGroup.Root label="Amount">
        <InputGroup.Input placeholder="0.00" physicalKeyboard />
      </InputGroup.Root>,
    );
    expect(screen.getByRole('group').getAttribute('aria-label')).toBe('Amount');
  });

  it.each([
    ['sm', '13.5px'],
    ['md', '16px'],
  ] as const)('gives the entry the %s shell the group was asked for', (size, fontSize) => {
    // The shell's height, corner and padding all come from the Root, so the
    // entry inside it has to be told the same size or the group is one size
    // and its text another. Off a handset, where the zoom floor would lift the
    // sm ink to 16 and stop it reporting the size.
    pinDesignWidth(breakpoint.md);
    render(
      <InputGroup.Root label="Amount" size={size}>
        <InputGroup.Input placeholder="0.00" physicalKeyboard />
      </InputGroup.Root>,
    );
    expect(declared(screen.getByPlaceholderText('0.00'), 'font-size')).toBe(fontSize);
    cleanup();
  });

  it('lays the addons out by `align`, not by the order they were written', () => {
    render(
      <InputGroup.Root label="Amount">
        {/* Deliberately back to front. */}
        <InputGroup.Addon align="inline-end">
          <Text>USD</Text>
        </InputGroup.Addon>
        <InputGroup.Input placeholder="0.00" physicalKeyboard />
        <InputGroup.Addon>
          <Text>$</Text>
        </InputGroup.Addon>
      </InputGroup.Root>,
    );
    expect(positionOf('$')).toBeLessThan(positionOf('USD'));
  });

  it('does not take the focus on mount', () => {
    render(
      <InputGroup.Root label="Image">
        <InputGroup.Input readOnly placeholder="Choisir une image" physicalKeyboard />
      </InputGroup.Root>,
    );
    expect(document.activeElement).toBe(document.body);
  });

  it('types into the entry when the padding beside it is pressed', () => {
    render(
      <InputGroup.Root label="Search">
        <InputGroup.Addon>
          <Text>@</Text>
        </InputGroup.Addon>
        <InputGroup.Input placeholder="Search" physicalKeyboard />
      </InputGroup.Root>,
    );
    const entry = screen.getByPlaceholderText('Search');
    expect(document.activeElement).not.toBe(entry);
    fireEvent.click(screen.getByText('@'));
    expect(document.activeElement).toBe(entry);
  });

  it('hands the entry to a caller that gave it a ref, and still focuses it from the padding', () => {
    const entry = createRef<TextInput>();
    render(
      <InputGroup.Root label="Amount">
        <InputGroup.Addon>
          <Text>$</Text>
        </InputGroup.Addon>
        <InputGroup.Input placeholder="0.00" physicalKeyboard entryRef={entry} />
      </InputGroup.Root>,
    );
    const input = screen.getByPlaceholderText('0.00');

    entry.current?.focus();
    const byRef = document.activeElement;
    entry.current?.blur();
    fireEvent.click(screen.getByText('$'));

    expect(byRef).toBe(input);
    expect(document.activeElement).toBe(input);
  });

  it("leaves an addon press of the caller's own working", () => {
    const onPress = vi.fn();
    render(
      <InputGroup.Root label="Search">
        <InputGroup.Input placeholder="Search" physicalKeyboard />
        <InputGroup.Addon align="inline-end" onPress={onPress}>
          <Text>go</Text>
        </InputGroup.Addon>
      </InputGroup.Root>,
    );
    fireEvent.click(screen.getByText('go'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('pulls the control at the addon edge back into the shell', () => {
    render(
      <InputGroup.Root label="Registry">
        <InputGroup.Input placeholder="https://" physicalKeyboard />
        <InputGroup.Addon align="inline-end">
          <InputGroup.Button label="Test" onPress={() => {}} />
        </InputGroup.Addon>
      </InputGroup.Root>,
    );
    // By the shell's own padding minus the inset, so a ghost button's fill
    // stops exactly where the well does.
    expect(declared(screen.getByLabelText('Test'), 'margin-right')).toBe('-6px');
  });

  it.each([
    ['inline-start', ['12px', '0px']],
    ['inline-end', ['0px', '12px']],
  ] as const)('keeps the %s addon off the edge it sits on alone', (align, room) => {
    pinDesignWidth(breakpoint.md);
    render(
      <InputGroup.Root label="Amount">
        <InputGroup.Input placeholder="0.00" physicalKeyboard />
        <InputGroup.Addon align={align}>
          <Text>USD</Text>
        </InputGroup.Addon>
      </InputGroup.Root>,
    );
    const addon = screen.getByText('USD').parentElement ?? document.body;

    expect(['padding-left', 'padding-right'].map((side) => declared(addon, side))).toEqual(room);
    expect(declared(addon, 'flex-direction')).toBe('row');
  });

  it('puts a block addon above or below the entry, ruled off where it is asked', () => {
    render(
      <InputGroup.Root label="Message">
        <InputGroup.Addon align="block-end" divider>
          <InputGroup.Text>120 left</InputGroup.Text>
        </InputGroup.Addon>
        <InputGroup.Textarea placeholder="Write" physicalKeyboard />
        <InputGroup.Addon align="block-start">
          <InputGroup.Text>To: all</InputGroup.Text>
        </InputGroup.Addon>
      </InputGroup.Root>,
    );
    const [above, below] = [screen.getByText('To: all'), screen.getByText('120 left')];

    expect(positionOf('To: all')).toBeLessThan(positionOf('120 left'));
    expect(declared(above.parentElement ?? above, 'border-bottom-width')).toBe('0px');
    expect(declared(below.parentElement ?? below, 'border-top-width')).toBe('1px');
  });

  it('fits an icon button to the shell, less its inset', () => {
    render(
      <InputGroup.Root label="Password">
        <InputGroup.Input placeholder="Password" physicalKeyboard />
        <InputGroup.Addon align="inline-end">
          <InputGroup.IconButton icon="eye" label="Show" onPress={() => {}} />
        </InputGroup.Addon>
      </InputGroup.Root>,
    );
    const button = screen.getByLabelText('Show');

    expect(declared(button, 'width')).toBe(declared(button, 'height'));
    expect(declared(button, 'margin-right')).toBe('-6px');
  });

  it.each([
    ['inline-start', [-6, 0], [0, 0]],
    ['inline-end', [0, 0], [0, -6]],
    ['block-end', [0, 0], [0, 0]],
  ] as const)('pulls only the button at the edge of an %s addon', (align, first, last) => {
    render(
      <InputGroup.Root label="Password">
        <InputGroup.Input placeholder="Password" physicalKeyboard />
        <InputGroup.Addon align={align}>
          <InputGroup.IconButton icon="eye" label="Show" onPress={() => {}} />
          <InputGroup.IconButton icon="x" label="Clear" onPress={() => {}} />
        </InputGroup.Addon>
      </InputGroup.Root>,
    );

    expect([pulls('Show'), pulls('Clear')]).toEqual([first, last]);
  });

  it('refuses a part used outside the Root, rather than rendering something wrong', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      render(
        <InputGroup.Addon>
          <Text>$</Text>
        </InputGroup.Addon>,
      ),
    ).toThrow(/InputGroup.Addon/);
    quiet.mockRestore();
  });
});
