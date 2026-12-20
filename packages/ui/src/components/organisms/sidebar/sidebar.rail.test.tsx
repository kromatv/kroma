// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { type SafeInsets, SafeInsetsProvider } from '#ui/lib/layout/safe-insets';
import { layout, onScreen } from '#ui/testing';
import { Sidebar, type SidebarRootProps, useSidebar } from './sidebar.component';
import { ASIDE_WIDTH, RAIL_WIDTH } from './sidebar-variants';

afterEach(cleanup);

const NOTCHED: SafeInsets = { top: 24, right: 0, bottom: 20, left: 44 };

function Reading() {
  const { folded, width } = useSidebar();
  return <Text>{`folded ${folded}, width ${width}`}</Text>;
}

function Library(props: Readonly<Omit<SidebarRootProps, 'children'>>) {
  return (
    <Sidebar.Root size="md" collapsible="rail" {...props}>
      <Sidebar.Aside>
        <Sidebar.Panel>
          <Sidebar.Item icon="home" current>
            Home
          </Sidebar.Item>
          <Sidebar.Item icon="inbox">
            <Sidebar.Label>Inbox</Sidebar.Label>
            <Sidebar.Hint>All caught up</Sidebar.Hint>
            <Sidebar.Trailing>24</Sidebar.Trailing>
          </Sidebar.Item>
        </Sidebar.Panel>
      </Sidebar.Aside>
      <Reading />
    </Sidebar.Root>
  );
}

function inRoom(ui: ReactElement, insets?: SafeInsets) {
  const framed = insets ? <SafeInsetsProvider insets={insets}>{ui}</SafeInsetsProvider> : ui;
  const view = render(onScreen(framed));
  const room = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(room ?? view.container, { width: 900, height: 720 });
  return view;
}

const landmark = () => getComputedStyle(screen.getByRole('navigation', { name: 'Sidebar' }));

describe('<Sidebar.Root collapsible="rail">', () => {
  it('folds to a rail that draws each name under its glyph', () => {
    inRoom(<Library defaultOpen={false} />);

    expect(screen.getByText('Home')).toBeDefined();
    expect(screen.getByText('Inbox')).toBeDefined();
    expect(screen.getByText(`folded true, width ${RAIL_WIDTH.md + 1}`)).toBeDefined();
  });

  it('leaves the quieter faces of a row off the rail', () => {
    inRoom(<Library defaultOpen={false} />);

    expect(screen.queryByText('All caught up')).toBeNull();
    expect(screen.queryByText('24')).toBeNull();
  });

  it('keeps the rows announced by their names', () => {
    inRoom(<Library defaultOpen={false} />);

    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Inbox' })).toBeDefined();
  });

  it('opens to the whole column', () => {
    inRoom(<Library />);

    expect(screen.getByText('All caught up')).toBeDefined();
    expect(screen.getByText(`folded false, width ${ASIDE_WIDTH.md + 1}`)).toBeDefined();
  });
});

describe('the column beside the page on a notched screen', () => {
  it('reaches under the notch on its own edge and counts it in its width', () => {
    inRoom(<Library defaultOpen={false} />, NOTCHED);

    expect(screen.getByText(`folded true, width ${RAIL_WIDTH.md + 1 + 44}`)).toBeDefined();
    expect(landmark().paddingLeft).toBe('44px');
  });

  it('holds its own width beside a page that sizes to what it holds', () => {
    inRoom(<Library defaultOpen />);

    expect([landmark().flexGrow, landmark().flexShrink, landmark().width]).toEqual([
      '0',
      '0',
      `${ASIDE_WIDTH.md}px`,
    ]);
  });

  it('starts under the status bar and ends over the home indicator', () => {
    inRoom(<Library />, NOTCHED);

    expect([landmark().paddingTop, landmark().paddingBottom]).toEqual(['24px', '20px']);
  });

  it('leaves the notch on the far edge to the page', () => {
    inRoom(<Library side="end" defaultOpen={false} />, NOTCHED);

    expect(screen.getByText(`folded true, width ${RAIL_WIDTH.md + 1}`)).toBeDefined();
  });
});
