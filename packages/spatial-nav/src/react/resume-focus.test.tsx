// @vitest-environment jsdom

import type { Direction, SpatialNavigator } from '@kromatv/spatial-nav';
import {
  NavigatorItem,
  NavigatorNode,
  NavigatorRoot,
  NavigatorView,
  type NodeHandle,
  useNavigator,
} from '@kromatv/spatial-nav/react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Activity, type ReactNode, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';

afterEach(cleanup);

const held: { nav: SpatialNavigator | null } = { nav: null };

function Capture() {
  const nav = useNavigator();
  useEffect(() => {
    held.nav = nav;
  }, [nav]);
  return null;
}

function Tile({ id }: Readonly<{ id: string }>) {
  return (
    <NavigatorItem viewProps={{ testID: id }}>
      {({ focused }) => <View testID={focused ? 'lit' : undefined} />}
    </NavigatorItem>
  );
}

const landed: string[] = [];

function EntryTile({ id }: Readonly<{ id: string }>) {
  const entry = useRef<NodeHandle>(null);
  useEffect(() => {
    entry.current?.focus();
  }, []);
  return (
    <NavigatorItem ref={entry} onFocus={() => landed.push(id)} viewProps={{ testID: id }}>
      {({ focused }) => <View testID={focused ? 'lit' : undefined} />}
    </NavigatorItem>
  );
}

const rows = (...lines: string[][]) =>
  lines.map((ids) => (
    <NavigatorView key={ids[0]} direction="horizontal">
      {ids.map((id) => (
        <Tile key={id} id={id} />
      ))}
    </NavigatorView>
  ));

type Mode = 'visible' | 'hidden';

interface PageProps {
  mode: Mode;
  resumes?: boolean;
  children: ReactNode;
}

function Page({ mode, resumes = true, children }: Readonly<PageProps>) {
  return (
    <Activity mode={mode}>
      <NavigatorNode resumes={resumes}>{children}</NavigatorNode>
    </Activity>
  );
}

const app = (page: ReactNode) => (
  <NavigatorRoot>
    <Capture />
    <Tile id="bar" />
    {page}
  </NavigatorRoot>
);

const LINES = [
  ['a0', 'a1', 'a2'],
  ['b0', 'b1', 'b2'],
];

const linesPage = (mode: Mode, lines: string[][] = LINES) =>
  app(<Page mode={mode}>{rows(...lines)}</Page>);

const entryPage = (mode: Mode) =>
  app(
    <Page mode={mode}>
      <EntryTile id="entry" />
      {rows(...LINES)}
    </Page>,
  );

const forgetfulPage = (mode: Mode) =>
  app(
    <Page mode={mode} resumes={false}>
      {rows(...LINES)}
    </Page>,
  );

const barePage = (mode: Mode) =>
  app(
    <Page mode={mode}>
      <Tile id="first" />
      <Tile id="second" />
    </Page>,
  );

const keptApp = (mode: Mode) => (
  <Activity mode={mode}>{app(<Page mode="visible">{rows(...LINES)}</Page>)}</Activity>
);

const press = (...directions: Direction[]) =>
  act(() => {
    for (const direction of directions) {
      held.nav?.handle(direction);
    }
  });

const lit = () => screen.getByTestId('lit').parentElement?.dataset.testid;

describe('a node that resumes', () => {
  it('takes the focus back to the tile it was left on when it is shown again', () => {
    const { rerender } = render(linesPage('visible'));
    press('down', 'down', 'down', 'right', 'right');
    expect(lit()).toBe('b2');

    rerender(linesPage('hidden'));
    expect(lit()).toBe('bar');
    rerender(linesPage('visible'));

    expect(lit()).toBe('b2');
  });

  it('takes the focus back to a tile that is in no row', () => {
    const { rerender } = render(barePage('visible'));
    press('down', 'down', 'down');
    expect(lit()).toBe('second');

    rerender(barePage('hidden'));
    rerender(barePage('visible'));

    expect(lit()).toBe('second');
  });

  it('leaves the focus where it is when it never held it', () => {
    const { rerender } = render(linesPage('visible'));
    press('down');

    rerender(linesPage('hidden'));
    rerender(linesPage('visible'));

    expect(lit()).toBe('bar');
  });

  it('settles on the row when the tile it was left on is gone', () => {
    const { rerender } = render(linesPage('visible'));
    press('down', 'down', 'down', 'right', 'right');

    rerender(linesPage('hidden'));
    rerender(
      linesPage('visible', [
        ['a0', 'a1', 'a2'],
        ['b0', 'b1'],
      ]),
    );

    expect(lit()).toBe('b0');
  });

  it('settles on itself when the whole row it was left on is gone', () => {
    const { rerender } = render(linesPage('visible'));
    press('down', 'down', 'down');

    rerender(linesPage('hidden'));
    rerender(linesPage('visible', [['a0', 'a1', 'a2']]));

    expect(lit()).toBe('a0');
  });

  it('takes the focus back when the whole navigator was hidden with it', () => {
    const { rerender } = render(keptApp('visible'));
    press('down', 'down', 'down', 'right');

    rerender(keptApp('hidden'));
    expect(screen.queryByTestId('lit')).toBeNull();
    rerender(keptApp('visible'));

    expect(lit()).toBe('b1');
  });

  it('never passes through the control the page opens on', () => {
    const { rerender } = render(entryPage('visible'));
    press('down', 'right');
    landed.length = 0;

    rerender(entryPage('hidden'));
    rerender(entryPage('visible'));

    expect(lit()).toBe('a1');
    expect(landed).toEqual([]);
  });

  it('is asked for: a node without it opens as if for the first time', () => {
    const { rerender } = render(forgetfulPage('visible'));
    press('down', 'down', 'down');

    rerender(forgetfulPage('hidden'));
    rerender(forgetfulPage('visible'));

    expect(lit()).toBe('bar');
  });
});
