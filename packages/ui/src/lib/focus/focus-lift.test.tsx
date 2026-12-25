// @vitest-environment jsdom
//
// The lift chain has to FALL as reliably as it rises. A container that stays
// lifted after its focus has gone paints over everything after it for the rest
// of the screen's life, and nothing on screen says why.

import { fireEvent, render, screen } from '@testing-library/react';
import { Profiler, type ReactNode, StrictMode } from 'react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusLiftHost, FocusLiftView, LIFTED, useFocusLift } from '#ui/lib/focus/focus-lift';

import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared } from '#ui/testing';

const lifted = () => declared(screen.getByTestId('host'), 'zIndex') === '1';

// The only focusable inside the host is the one under test, so nothing inside
// can inherit the focus when it goes: whatever the navigator does next, this
// host is no longer holding anything.
function tree(withTile: boolean) {
  return (
    <FocusScope>
      <FocusLiftHost>
        {(held) => (
          <View testID="host" style={held ? LIFTED : undefined}>
            {withTile ? <Focusable label="Tile" autoFocus /> : null}
          </View>
        )}
      </FocusLiftHost>
      <Focusable label="Elsewhere" />
    </FocusScope>
  );
}

describe('the focus lift chain', () => {
  it('lifts the container that holds the focus', () => {
    render(tree(true));
    expect(lifted()).toBe(true);
  });

  it('drops the container when the focused control unmounts', () => {
    const { rerender } = render(tree(true));
    expect(lifted()).toBe(true);

    // The tile goes away while it still holds the focus: a rail whose data
    // refreshed under it, a control shed by a layout, a row that emptied.
    // Nothing delivers a blur to a component that is no longer there.
    rerender(tree(false));

    expect(lifted()).toBe(false);
  });
});

const holder = (label: string) => screen.getByLabelText(label).parentElement as HTMLElement;

function pair() {
  render(
    <FocusScope>
      <FocusLiftView>
        <Focusable label="Tile" autoFocus />
      </FocusLiftView>
      <FocusLiftView>
        <Focusable label="Elsewhere" />
      </FocusLiftView>
    </FocusScope>,
  );
}

describe('a lifting container', () => {
  it('rises above the container beside it while it holds the focus', () => {
    pair();
    expect(declared(holder('Tile'), 'zIndex')).toBe('1');
  });

  it('grounds itself on a number rather than on nothing', () => {
    pair();

    expect(declared(holder('Elsewhere'), 'zIndex')).toBe('0');
  });
});

function Holder() {
  const lift = useFocusLift();
  return (
    <button type="button" onClick={() => lift?.(true)} onBlur={() => lift?.(false)}>
      Tile
    </button>
  );
}

const INNER = (
  <FocusLiftView>
    <Holder />
  </FocusLiftView>
);

function Row({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <FocusLiftHost>
      {(held) => (
        <View testID="host" style={held ? LIFTED : undefined}>
          {children}
        </View>
      )}
    </FocusLiftHost>
  );
}

describe('the containers around a control', () => {
  it('rise together and fall together, each in one draw', () => {
    const drawn = vi.fn();
    render(
      <Profiler id="row" onRender={drawn}>
        <FocusLiftView>{INNER}</FocusLiftView>
      </Profiler>,
    );
    const tile = screen.getByRole('button');
    const levels = () => {
      const inner = tile.parentElement;
      return [inner, inner?.parentElement].map((box) => box && declared(box, 'zIndex'));
    };
    drawn.mockClear();

    fireEvent.click(tile);
    expect(levels()).toEqual(['1', '1']);
    fireEvent.blur(tile);

    expect(levels()).toEqual(['0', '0']);
    expect(drawn).toHaveBeenCalledTimes(2);
  });

  it('fall when the part that holds the focus goes away', () => {
    const { rerender } = render(<Row>{INNER}</Row>);
    fireEvent.click(screen.getByRole('button'));
    expect(lifted()).toBe(true);

    rerender(<Row />);

    expect(lifted()).toBe(false);
  });
});

function nested() {
  render(
    <StrictMode>
      <FocusScope>
        <FocusLiftView>
          <FocusLiftView>
            <Focusable label="Tile" autoFocus />
          </FocusLiftView>
        </FocusLiftView>
      </FocusScope>
    </StrictMode>,
  );
}

// The app mounts under <StrictMode> (mount.web.tsx), which double-invokes
// renders and effects. A lift chain that reports from inside its `setHeld`
// updater is counted twice there and warns that it updated one component while
// another rendered - which is what left the ring on every tile it had passed.
describe('a lift chain under StrictMode', () => {
  it('never updates one container while another is rendering', () => {
    const said: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => said.push(String(a[0])));

    nested();

    spy.mockRestore();
    expect(said.filter((line) => /while rendering a different component/.test(line))).toEqual([]);
  });

  it('lifts every container between the control and the screen exactly once', () => {
    nested();

    const inner = screen.getByLabelText('Tile').parentElement as HTMLElement;
    expect(declared(inner, 'zIndex')).toBe('1');
    expect(declared(inner.parentElement as HTMLElement, 'zIndex')).toBe('1');
  });
});
