import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { FocusPlace } from './focus-place.component';
import { FocusColumn, FocusRegion, FocusScope } from './focus-scope.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  clearPressGuard();
});

const lit = (label: string) => wearsRing(screen.getByLabelText(label));

const press = (key: string) =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });

const list = (places: readonly number[]) => (
  <FocusScope>
    <FocusColumn>
      {places.map((at) => (
        <FocusPlace key={at} at={at}>
          <Focusable label={`Line ${at}`} autoFocus={at === 1} />
        </FocusPlace>
      ))}
    </FocusColumn>
  </FocusScope>
);

describe('FocusPlace', () => {
  it('puts a line that mounts late where it belongs in the list', () => {
    const view = render(list([1, 2]));
    view.rerender(list([0, 1, 2]));

    press('ArrowUp');

    expect(lit('Line 0')).toBe(true);
  });

  it('is where the remote lands on the way into its group', () => {
    render(
      <FocusScope>
        <FocusColumn>
          <Focusable label="Play" autoFocus />
          <FocusRegion>
            <FocusPlace at={0}>
              <Focusable label="Season 1" />
            </FocusPlace>
            <FocusPlace at={1} preferred>
              <Focusable label="Episode 1" />
            </FocusPlace>
          </FocusRegion>
        </FocusColumn>
      </FocusScope>,
    );

    press('ArrowDown');

    expect(lit('Episode 1')).toBe(true);
  });
});
