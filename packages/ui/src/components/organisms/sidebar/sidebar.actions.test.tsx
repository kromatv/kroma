// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { IconButton } from '#ui/components/atoms/icon-button';
import { layout, onScreen } from '#ui/testing';
import { Sidebar, type SidebarRootProps } from './sidebar.component';

afterEach(cleanup);

function Projects(props: Readonly<Omit<SidebarRootProps, 'children'>>) {
  return (
    <Sidebar.Root size="md" {...props}>
      <Sidebar.Aside>
        <Sidebar.Panel>
          <Sidebar.Item icon="home" current>
            <Sidebar.Label>Home</Sidebar.Label>
            <Sidebar.Actions>
              <IconButton icon="plus" label="Add Project" variant="ghost" diameter={28} />
            </Sidebar.Actions>
          </Sidebar.Item>
        </Sidebar.Panel>
      </Sidebar.Aside>
    </Sidebar.Root>
  );
}

function inRoom(props: Readonly<Omit<SidebarRootProps, 'children'>> = {}) {
  const view = render(onScreen(<Projects {...props} />));
  const room = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(room ?? view.container, { width: 1024, height: 720 });
}

const home = () => screen.getByRole('link', { name: 'Home' });

describe('the actions of a sidebar row', () => {
  it('stand beside the row rather than in it', () => {
    inRoom();

    const add = screen.getByRole('button', { name: 'Add Project' });

    expect(home().contains(add)).toBe(false);
  });

  it('leave the row the rest of its line', () => {
    inRoom();

    expect(getComputedStyle(home()).flexGrow).toBe('1');
  });

  it('are left out while the sidebar is folded to its icons', () => {
    inRoom({ collapsible: 'icon', defaultOpen: false });

    expect(home()).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add Project' })).toBeNull();
  });

  it('are left off the rail', () => {
    inRoom({ collapsible: 'rail', defaultOpen: false });

    expect(screen.getByText('Home')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add Project' })).toBeNull();
  });
});
