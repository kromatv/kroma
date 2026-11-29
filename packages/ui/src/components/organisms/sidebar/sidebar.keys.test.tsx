// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { layout, onScreen, wearsRing } from '#ui/testing';
import { Sidebar } from './sidebar.component';

afterEach(cleanup);

function Workspace() {
  return (
    <Sidebar.Root>
      <Sidebar.Aside>
        <Sidebar.Panel>
          <Sidebar.Group>
            <Sidebar.GroupLabel>Platform</Sidebar.GroupLabel>
            <Sidebar.Item icon="home">Home</Sidebar.Item>
            <Sidebar.Item icon="inbox" current>
              Inbox
            </Sidebar.Item>
            <Sidebar.Submenu icon="terminal-2">
              <Sidebar.Label>Playground</Sidebar.Label>
              <Sidebar.Item>History</Sidebar.Item>
              <Sidebar.Item>Starred</Sidebar.Item>
            </Sidebar.Submenu>
          </Sidebar.Group>
        </Sidebar.Panel>
        <Sidebar.Handle />
      </Sidebar.Aside>
      <Button label="Page" autoFocus onPress={() => {}} />
    </Sidebar.Root>
  );
}

function onRemote() {
  const view = render(onScreen(<Workspace />, { remote: true }));
  const room = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(room ?? view.container, { width: 1280, height: 720 });
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const lit = (name: string) => wearsRing(screen.queryByLabelText(name));

describe('<Sidebar> under a remote', () => {
  it('enters the sidebar on the current row', () => {
    onRemote();

    press('ArrowLeft');

    expect(lit('Inbox')).toBe(true);
  });

  it('walks the rows with Down', () => {
    onRemote();
    press('ArrowLeft');

    press('ArrowDown');

    expect(lit('Playground')).toBe(true);
  });

  it('opens a submenu list on OK and walks into it', () => {
    onRemote();
    press('ArrowLeft');
    press('ArrowDown');
    press('Enter');

    press('ArrowDown');

    expect(lit('History')).toBe(true);
  });

  it('leaves for the page on Right', () => {
    onRemote();
    press('ArrowLeft');
    press('ArrowUp');

    press('ArrowRight');

    expect(lit('Page')).toBe(true);
  });
});
