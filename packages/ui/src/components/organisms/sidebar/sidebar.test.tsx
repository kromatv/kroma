// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import type { ControlSize } from '#ui/lib/field-shell';
import { OverlayHost } from '#ui/lib/overlay-host.component';
import { I18nProvider } from '#ui/services/i18n';
import { layout, onScreen } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Sidebar, type SidebarRootProps } from './sidebar.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function Workspace(props: Readonly<Omit<SidebarRootProps, 'children'>>) {
  return (
    <Sidebar.Root {...props}>
      <Sidebar.Aside>
        <Sidebar.Panel>
          <Sidebar.Group>
            <Sidebar.GroupLabel>Platform</Sidebar.GroupLabel>
            <Sidebar.Item icon="home">Home</Sidebar.Item>
            <Sidebar.Item icon="inbox" current>
              <Sidebar.Label>Inbox</Sidebar.Label>
              <Sidebar.Trailing>24</Sidebar.Trailing>
            </Sidebar.Item>
            <Sidebar.Submenu icon="terminal-2">
              <Sidebar.Label>Playground</Sidebar.Label>
              <Sidebar.Item>History</Sidebar.Item>
              <Sidebar.Item>Starred</Sidebar.Item>
            </Sidebar.Submenu>
          </Sidebar.Group>
          <Sidebar.Group collapsible>
            <Sidebar.GroupLabel>Help</Sidebar.GroupLabel>
            <Sidebar.Item icon="lifebuoy">Support</Sidebar.Item>
          </Sidebar.Group>
        </Sidebar.Panel>
        <Sidebar.Handle />
      </Sidebar.Aside>
      <Sidebar.Trigger />
      <Button label="Page" />
    </Sidebar.Root>
  );
}

const toggle = () => screen.getByRole('button', { name: 'Toggle Sidebar' });

function inRoom(ui: ReactElement, width = 1024) {
  const view = render(ui);
  const room = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(room ?? view.container, { width, height: 720 });
  return view;
}

function click(element: HTMLElement) {
  clearPressGuard();
  fireEvent.click(element);
}

describe('<Sidebar> under a pointer', () => {
  it('is a navigation landmark named in the reader language', () => {
    inRoom(onScreen(<Workspace />));

    expect(screen.getByRole('navigation', { name: 'Sidebar' })).toBeDefined();
  });

  it('marks the current row as the page being shown', () => {
    inRoom(onScreen(<Workspace />));

    expect(screen.getByRole('link', { name: 'Inbox' }).getAttribute('aria-current')).toBe('page');
  });

  it('folds to its icons on the trigger, each row keeping its name', () => {
    inRoom(onScreen(<Workspace collapsible="icon" />));

    click(toggle());

    expect(screen.queryByText('Inbox')).toBeNull();
    expect(screen.getByRole('link', { name: 'Inbox' })).toBeDefined();
  });

  it('leaves the group labels and the counts out while folded', () => {
    inRoom(onScreen(<Workspace collapsible="icon" defaultOpen={false} />));

    expect(screen.queryByText('Platform')).toBeNull();
    expect(screen.queryByText('24')).toBeNull();
  });

  it('slides away on the trigger when it collapses offcanvas', () => {
    inRoom(onScreen(<Workspace />));

    click(toggle());

    expect(screen.queryByRole('navigation', { name: 'Sidebar' })).toBeNull();
  });

  it('keeps its column on the trigger when it cannot collapse', () => {
    inRoom(onScreen(<Workspace collapsible="none" />));

    click(toggle());

    expect(screen.getByRole('navigation', { name: 'Sidebar' })).toBeDefined();
  });

  it('says the trigger closed it, and that it is no longer expanded', () => {
    const onOpenChange = vi.fn();
    inRoom(onScreen(<Workspace onOpenChange={onOpenChange} />));

    click(toggle());

    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: 'toggle' }));
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens a submenu list under its row on a press', () => {
    inRoom(onScreen(<Workspace />));

    click(screen.getByRole('button', { name: 'Playground' }));

    expect(screen.getByRole('link', { name: 'History' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Playground' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('opens the sidebar and the list on a press of a folded submenu', () => {
    const onOpenChange = vi.fn();
    inRoom(
      onScreen(<Workspace collapsible="icon" defaultOpen={false} onOpenChange={onOpenChange} />),
    );

    click(screen.getByRole('button', { name: 'Playground' }));

    expect(screen.getByRole('link', { name: 'History' })).toBeDefined();
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: 'submenu' }));
  });

  it('folds a collapsible group under its label', () => {
    inRoom(onScreen(<Workspace />));

    click(screen.getByRole('button', { name: 'Help' }));

    expect(screen.queryByRole('link', { name: 'Support' })).toBeNull();
  });

  it('runs a row press', () => {
    const onPress = vi.fn();
    inRoom(
      onScreen(
        <Sidebar.Root>
          <Sidebar.Aside>
            <Sidebar.Item onPress={onPress}>Home</Sidebar.Item>
          </Sidebar.Aside>
        </Sidebar.Root>,
      ),
    );

    click(screen.getByRole('link', { name: 'Home' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

function TeamRow(props: Readonly<Omit<SidebarRootProps, 'children'>>) {
  return (
    <Sidebar.Root {...props}>
      <Sidebar.Aside>
        <Sidebar.Header>
          <Sidebar.Item>
            <Sidebar.Label>Acme Inc</Sidebar.Label>
            <Sidebar.Hint>Enterprise</Sidebar.Hint>
          </Sidebar.Item>
        </Sidebar.Header>
      </Sidebar.Aside>
    </Sidebar.Root>
  );
}

describe('a row hint', () => {
  it.each<ControlSize>(['md', 'tv'])('is drawn under the row name at the %s size', (size) => {
    inRoom(onScreen(<TeamRow size={size} />));

    expect(screen.getByText('Enterprise')).toBeDefined();
  });

  it('is left out while the sidebar is folded to its icons', () => {
    inRoom(onScreen(<TeamRow collapsible="icon" defaultOpen={false} />));

    expect(screen.queryByText('Enterprise')).toBeNull();
  });
});

describe('the strip along the sidebar edge', () => {
  it('closes the sidebar on a press, for a pointer with no navigator', () => {
    const onOpenChange = vi.fn();
    inRoom(
      <I18nProvider locale="en">
        <Workspace collapsible="icon" onOpenChange={onOpenChange} />
      </I18nProvider>,
    );

    click(screen.getAllByRole('button', { name: 'Toggle Sidebar' })[0] ?? document.body);

    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: 'handle' }));
  });

  it('is not drawn where a navigator drives the screen', () => {
    inRoom(onScreen(<Workspace />));

    expect(screen.getAllByRole('button', { name: 'Toggle Sidebar' })).toHaveLength(1);
  });
});

describe('<Sidebar> in a narrow room', () => {
  it('draws no column beside the page', () => {
    inRoom(onScreen(<Workspace />), 360);

    expect(screen.queryByRole('navigation', { name: 'Sidebar' })).toBeNull();
  });

  it('opens as a sheet from the trigger', () => {
    inRoom(
      onScreen(
        <OverlayHost>
          <Workspace />
        </OverlayHost>,
      ),
      360,
    );

    click(toggle());

    expect(screen.getByRole('link', { name: 'Inbox' })).toBeDefined();
  });

  it('closes the sheet on a press of a row', () => {
    const onSheetOpenChange = vi.fn();
    inRoom(
      onScreen(
        <OverlayHost>
          <Workspace defaultSheetOpen onSheetOpenChange={onSheetOpenChange} />
        </OverlayHost>,
      ),
      360,
    );

    click(screen.getByRole('link', { name: 'Home' }));

    expect(onSheetOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: 'item' }),
    );
  });
});
