// @vitest-environment jsdom

import type { Direction, SpatialNavigator } from '@kromatv/spatial-nav';
import {
  DefaultFocus,
  NavigatorItem,
  NavigatorRoot,
  NavigatorView,
  type NodeHandle,
  useNavigator,
} from '@kromatv/spatial-nav/react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(cleanup);

function Tile({ id }: Readonly<{ id: string }>) {
  return <NavigatorItem>{({ focused }) => <View testID={focused ? 'lit' : id} />}</NavigatorItem>;
}

function EntryTile({ id }: Readonly<{ id: string }>) {
  const entry = useRef<NodeHandle>(null);
  useEffect(() => {
    entry.current?.focus();
  }, []);
  return (
    <NavigatorItem ref={entry}>
      {({ focused }) => <View testID={focused ? 'lit' : id} />}
    </NavigatorItem>
  );
}

const held: { nav: SpatialNavigator | null } = { nav: null };

function Capture() {
  const nav = useNavigator();
  useEffect(() => {
    held.nav = nav;
  }, [nav]);
  return null;
}

function press(direction: Direction) {
  let handled: boolean | undefined;
  act(() => {
    handled = held.nav?.handle(direction);
  });
  return handled;
}

describe('an imperative focus', () => {
  it('lands when it is asked for in the same commit as the registration', () => {
    render(
      <NavigatorRoot>
        <NavigatorView direction="horizontal">
          <Tile id="a" />
          <EntryTile id="b" />
        </NavigatorView>
      </NavigatorRoot>,
    );

    expect(screen.queryByTestId('b')).toBeNull();
  });

  it('leaves exactly one item lit', () => {
    render(
      <NavigatorRoot>
        <NavigatorView direction="horizontal">
          <Tile id="a" />
          <EntryTile id="b" />
        </NavigatorView>
      </NavigatorRoot>,
    );

    expect(screen.queryAllByTestId('lit')).toHaveLength(1);
  });

  it('outranks a <DefaultFocus> that claimed after it', () => {
    render(
      <NavigatorRoot>
        <NavigatorView direction="horizontal">
          <EntryTile id="b" />
          <DefaultFocus>
            <Tile id="c" />
          </DefaultFocus>
        </NavigatorView>
      </NavigatorRoot>,
    );

    expect(screen.queryByTestId('b')).toBeNull();
  });
});

interface PressedProps {
  onKey?: (direction: Direction) => boolean;
  onSelect?: () => void;
  onLongSelect?: () => void;
}

function Pressed(props: Readonly<PressedProps>) {
  return (
    <NavigatorRoot>
      <Capture />
      <NavigatorView direction="horizontal">
        <DefaultFocus>
          <NavigatorItem {...props}>{() => <View testID="a" />}</NavigatorItem>
        </DefaultFocus>
        <Tile id="b" />
      </NavigatorView>
    </NavigatorRoot>
  );
}

describe('a key pressed on a node', () => {
  it('goes no further once the node answered it', () => {
    const onKey = vi.fn(() => true);
    render(<Pressed onKey={onKey} />);

    press('right');

    expect(onKey).toHaveBeenCalledWith('right');
    expect(screen.getByTestId('b')).toBeDefined();
  });

  it('moves the focus when the node has no answer for it', () => {
    render(<Pressed onKey={() => false} />);

    press('right');

    expect(screen.queryByTestId('b')).toBeNull();
  });

  it('long-selects a node that holds', () => {
    const onSelect = vi.fn();
    const onLongSelect = vi.fn();
    render(<Pressed onSelect={onSelect} onLongSelect={onLongSelect} />);

    press('hold');

    expect(onLongSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('answers with the handler of the last render, not of the first', () => {
    const first = vi.fn();
    const last = vi.fn();
    const { rerender } = render(<Pressed onSelect={first} />);
    rerender(<Pressed onSelect={last} />);

    press('enter');

    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
  });
});

describe('a node with a preferred child', () => {
  it('lands a move on that child rather than on the first', () => {
    render(
      <NavigatorRoot>
        <Capture />
        <NavigatorView direction="vertical">
          <DefaultFocus>
            <Tile id="top" />
          </DefaultFocus>
          <NavigatorView direction="horizontal">
            <Tile id="a" />
            <NavigatorItem preferred>
              {({ focused }) => <View testID={focused ? 'lit' : 'b'} />}
            </NavigatorItem>
          </NavigatorView>
        </NavigatorView>
      </NavigatorRoot>,
    );

    press('down');

    expect(screen.queryByTestId('b')).toBeNull();
    expect(screen.getByTestId('a')).toBeDefined();
  });
});
