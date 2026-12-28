import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { FocusRegion, FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, wearsRing } from '#ui/testing';
import { ChosenFrame } from './chosen-frame.component';
import { FocusRing } from './focus-ring.component';
import { Focusable, type FocusableProps } from './focusable.component';

const frame = <ChosenFrame radius="xl" />;

function show(children: ReactNode, control: Partial<FocusableProps> = {}) {
  render(
    <FocusScope>
      <FocusRegion>
        <Focusable label="Tile" onPress={() => {}} {...control}>
          {children}
        </Focusable>
      </FocusRegion>
    </FocusScope>,
  );
}

const tile = () => screen.getByLabelText('Tile');
const parts = () => [tile(), ...tile().querySelectorAll('*')];
const framed = () => parts().some((part) => declared(part, 'borderTopWidth') === '3px');
const ringed = () => parts().some(wearsRing);

describe('the frame of the tile that is the one chosen', () => {
  it('stands while the tile wears no ring', () => {
    show(frame);

    expect([framed(), ringed()]).toEqual([true, false]);
  });

  it.each([
    ['the control', frame],
    ['a part of it', <FocusRing key="art">{frame}</FocusRing>],
  ])('gives way to the ring on %s', (_where, children) => {
    show(children, { autoFocus: true });

    expect([framed(), ringed()]).toEqual([false, true]);
  });

  it('gives way under the pointer to the ring a part wears, and comes back', () => {
    show(<FocusRing>{frame}</FocusRing>);

    fireEvent.pointerEnter(tile());
    const under = [framed(), ringed()];
    fireEvent.pointerLeave(tile());

    expect([under, [framed(), ringed()]]).toEqual([
      [false, true],
      [true, false],
    ]);
  });

  it('stands under the pointer where the control draws no ring for it', () => {
    show(frame);

    fireEvent.pointerEnter(tile());

    expect([framed(), ringed()]).toEqual([true, false]);
  });

  it('stands under the focus of a control that opted out of the ring', () => {
    show(frame, { autoFocus: true, ring: false });

    expect([framed(), ringed()]).toEqual([true, false]);
  });

  it('stands on a picture that is no control', () => {
    render(<div data-testid="picture">{frame}</div>);

    const drawn = screen.getByTestId('picture').firstElementChild;

    expect(drawn && declared(drawn, 'borderTopWidth')).toBe('3px');
  });
});
