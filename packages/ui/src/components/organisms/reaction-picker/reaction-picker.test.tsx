// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { ReactionFace } from '#ui/components/atoms/reaction-face';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { ReactionPicker, type ReactionPickerRootProps } from './reaction-picker.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function Rate(props: Readonly<Omit<ReactionPickerRootProps, 'label' | 'children'>>) {
  return (
    <ReactionPicker.Root label="Rate" presentation="panel" {...props}>
      <ReactionPicker.Trigger icon="thumb-up" />
      <ReactionPicker.Item value="not-for-me" icon="thumb-down" label="Not for me" />
      <ReactionPicker.Item value="like" icon="thumb-up" label="Like" />
      <ReactionPicker.Item value="love" icon="heart" activeIcon="heart-filled" label="Love" />
    </ReactionPicker.Root>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

function choose(name: string) {
  fireEvent.click(screen.getByRole('button', { name: /^Rate/ }));
  fireEvent.click(button(name));
  clearPressGuard();
}

describe('<ReactionPicker> under a pointer', () => {
  it('names the trigger by its label until a reaction is held', () => {
    render(<Rate />);

    expect(button('Rate')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Like' })).toBeNull();
  });

  it('opens the items and says which one is held', () => {
    render(<Rate defaultValue="like" />);

    fireEvent.click(button('Rate: Like'));

    expect(button('Like').getAttribute('aria-pressed')).toBe('true');
    expect(button('Love').getAttribute('aria-pressed')).toBe('false');
  });

  it('holds the item chosen in place of the last and closes', () => {
    const onValueChange = vi.fn();
    render(<Rate defaultValue="not-for-me" onValueChange={onValueChange} />);

    choose('Love');

    expect(onValueChange).toHaveBeenCalledWith('love', expect.anything());
    expect(button('Rate: Love')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Like' })).toBeNull();
  });

  it('takes the held reaction back when it is chosen again', () => {
    const onValueChange = vi.fn();
    render(<Rate defaultValue="love" onValueChange={onValueChange} />);

    choose('Love');

    expect(onValueChange).toHaveBeenCalledWith(null, expect.anything());
    expect(button('Rate')).toBeTruthy();
  });

  it('follows the value it is given', () => {
    const { rerender } = render(<Rate value={null} />);

    rerender(<Rate value="like" />);

    expect(button('Rate: Like')).toBeTruthy();
  });
});

function Faces() {
  return (
    <ReactionPicker.Root label="React" presentation="panel">
      <ReactionPicker.Trigger icon="mood-smile" />
      <ReactionPicker.Item value="heart" label="Love">
        <ReactionFace kind="heart" />
      </ReactionPicker.Item>
      <ReactionPicker.Item value="fire" label="Fire">
        <ReactionFace kind="fire" />
      </ReactionPicker.Item>
    </ReactionPicker.Root>
  );
}

const SIX = ['heart', 'laugh', 'wow', 'sad', 'fire', 'star'] as const;

function SixFaces() {
  return (
    <ReactionPicker.Root label="React" presentation="panel">
      <ReactionPicker.Trigger icon="mood-smile" />
      {SIX.map((kind) => (
        <ReactionPicker.Item key={kind} value={kind} label={kind}>
          <ReactionFace kind={kind} />
        </ReactionPicker.Item>
      ))}
    </ReactionPicker.Root>
  );
}

describe('<ReactionPicker> of drawn faces', () => {
  it('holds six faces in the narrowest panel, which a phone has room for', () => {
    render(<SixFaces />);

    fireEvent.click(button('React'));

    expect(declared(screen.getByRole('dialog'), 'width')).toBe('320px');
  });

  it('draws each face as a button named by its label, with no label under it', () => {
    render(<Faces />);

    fireEvent.click(button('React'));

    expect([button('Fire').querySelector('svg'), screen.queryByText('Fire')]).toEqual([
      expect.anything(),
      null,
    ]);
  });

  it('puts the face chosen on the trigger', () => {
    render(<Faces />);
    fireEvent.click(button('React'));

    fireEvent.click(button('Fire'));
    clearPressGuard();

    expect(button('React: Fire').querySelector('svg')).toBeTruthy();
  });
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function Remote({ held = 'like' }: Readonly<{ held?: string | null }>) {
  return (
    <FocusScope>
      <Focusable label="Behind" />
      <ReactionPicker.Root label="Rate" defaultValue={held} presentation="dialog">
        <ReactionPicker.Trigger icon="thumb-up" autoFocus />
        <ReactionPicker.Item value="not-for-me" icon="thumb-down" label="Not for me" />
        <ReactionPicker.Item value="like" icon="thumb-up" label="Like" />
        <ReactionPicker.Item value="love" icon="heart" label="Love" />
      </ReactionPicker.Root>
    </FocusScope>
  );
}

function openByRemote() {
  press('Enter');
  clearPressGuard();
}

describe('<ReactionPicker> under a D-pad', () => {
  it('opens in a dialog with the ring on the held reaction', () => {
    render(<Remote />);

    openByRemote();

    expect(screen.getByRole('dialog', { name: 'Rate' })).toBeTruthy();
    expect(wearsRing(screen.queryByLabelText('Like'))).toBe(true);
  });

  it('opens on the first reaction while none is held', () => {
    render(<Remote held={null} />);

    openByRemote();

    expect(wearsRing(screen.queryByLabelText('Not for me'))).toBe(true);
  });

  it('walks the reactions sideways and holds the one OK is pressed on', () => {
    render(<Remote />);
    openByRemote();

    press('ArrowRight');
    press('Enter');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Rate: Love' })).toBeTruthy();
  });
});
