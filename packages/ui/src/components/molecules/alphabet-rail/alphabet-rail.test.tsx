// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { color } from '#ui/core';
import { declared } from '#ui/testing';
import { AlphabetRail } from './alphabet-rail.component';

function PlatformGlass() {
  return null;
}

afterEach(cleanup);

const LETTERS = ['#', 'A', 'B', 'C'];
const AVAILABLE = new Set(['A', 'C']);

function letters() {
  return LETTERS.map((letter) => (
    <AlphabetRail.Item
      key={letter}
      value={letter}
      disabled={!AVAILABLE.has(letter)}
      label={`Jump to ${letter}`}
    />
  ));
}

function rail(onJump = vi.fn(), range?: { first: string; last: string }) {
  render(
    <AlphabetRail.Root range={range} onJump={onJump} label="Alphabet">
      {letters()}
    </AlphabetRail.Root>,
  );
  return onJump;
}

describe('AlphabetRail parts', () => {
  it('is a namespace of parts, not a component', () => {
    expect(typeof AlphabetRail).toBe('object');
    expect(Object.keys(AlphabetRail).sort()).toEqual(['Item', 'Root']);
  });

  it('refuses a letter written outside a rail', () => {
    expect(() => render(<AlphabetRail.Item value="A" />)).toThrow(
      '<AlphabetRail.Item> must be used inside <AlphabetRail.Root>',
    );
  });

  it('names a letter after itself when the host gives no name', () => {
    render(
      <AlphabetRail.Root label="Alphabet" onJump={vi.fn()}>
        <AlphabetRail.Item value="A" />
      </AlphabetRail.Root>,
    );
    expect(screen.getByLabelText('A')).toBeTruthy();
  });
});

const ink = (letter: string) => {
  const node = Array.from(document.querySelectorAll('div')).find((el) => el.textContent === letter);
  return getComputedStyle(node as HTMLElement).color;
};

describe('AlphabetRail', () => {
  it('renders every letter, but only present ones as buttons', () => {
    rail();
    expect(screen.getByText('#')).toBeTruthy();
    expect(screen.getByText('B')).toBeTruthy();
    expect(screen.getByLabelText('Jump to A')).toBeTruthy();
    expect(screen.getByLabelText('Jump to C')).toBeTruthy();
    expect(screen.queryByLabelText('Jump to B')).toBeNull();
    expect(screen.queryByLabelText('Jump to #')).toBeNull();
  });

  it('is one focus stop per PRESENT letter and none for the rail', () => {
    // A dimmed bucket is a face, not a control: the remote must not stop on a
    // letter that cannot take it anywhere.
    const { container } = render(
      <AlphabetRail.Root label="Alphabet" onJump={vi.fn()}>
        {letters()}
      </AlphabetRail.Root>,
    );
    expect(container.querySelectorAll('[tabindex]')).toHaveLength(AVAILABLE.size);
  });

  it('reports a jump when a present letter is pressed', () => {
    const onJump = rail();
    fireEvent.click(screen.getByLabelText('Jump to C'));
    expect(onJump).toHaveBeenCalledWith('C');
  });

  it('fixes its rows to a thumb when sized for a hand', () => {
    render(
      <AlphabetRail.Root label="Alphabet" size="sm" onJump={vi.fn()}>
        {letters()}
      </AlphabetRail.Root>,
    );

    expect(declared(screen.getByLabelText('Jump to A'), 'height')).toBe('21px');
  });

  it('accepts a range without a matching letter without crashing', () => {
    rail(vi.fn(), { first: 'Z', last: 'Z' });
    expect(screen.getByLabelText('Alphabet')).toBeTruthy();
  });

  it('lights the letters the lens covers and dims the rest', () => {
    rail(vi.fn(), { first: 'A', last: 'A' });
    expect(ink('A')).not.toBe(ink('C'));
  });
});

const clear = /transparent|rgba\(0, 0, 0, 0\)/;

function railOnGlass() {
  render(
    <KitProvider config={{ glass: PlatformGlass }}>
      <AlphabetRail.Root label="Alphabet" onJump={vi.fn()}>
        {letters()}
      </AlphabetRail.Root>
    </KitProvider>,
  );
  return screen.getByLabelText('Alphabet');
}

describe('AlphabetRail on the platform glass', () => {
  it('keeps its own fill and edge where the shell registered no glass', () => {
    rail();
    const capsule = getComputedStyle(screen.getByLabelText('Alphabet'));
    expect(capsule.backgroundColor).not.toMatch(clear);
    expect(capsule.borderTopColor).not.toMatch(clear);
  });

  it('drops them where it floats on the glass, so the glass reads through', () => {
    const capsule = getComputedStyle(railOnGlass());
    expect(capsule.backgroundColor).toMatch(clear);
    expect(capsule.borderTopColor).toMatch(clear);
  });

  it('inks an idle letter in the full text colour so it reads over the glass', () => {
    railOnGlass();
    expect(ink('C')).toBe(color('text'));
  });
});
