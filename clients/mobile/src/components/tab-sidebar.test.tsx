// @vitest-environment jsdom

import { Sidebar } from '@kromatv/ui/kit';
import { layout, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TABS } from '#mobile/lib/tab-destinations';

const app = vi.hoisted(() => ({
  user: { id: 'u1', username: 'Ana', email: 'ana@kroma.tv', kids: false },
}));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ user: app.user }),
  useClient: () => ({ media: { artwork: { resolve: () => null } } }),
}));
vi.mock('#mobile/components/avatar.component', () => ({ Avatar: () => null }));

const { TabSidebar } = await import('./tab-sidebar.component');

afterEach(cleanup);

const keyOf = (name: string) => `${name}-key`;

function tabs(shown: string, names: readonly string[] = TABS.map(({ name }) => name)) {
  const titles = new Map<string, string>(TABS.map(({ name, title }) => [name, title]));
  return {
    state: {
      index: names.indexOf(shown),
      routes: names.map((name) => ({ key: keyOf(name), name })),
    },
    descriptors: Object.fromEntries(
      names.map((name) => [keyOf(name), { options: { title: titles.get(name) } }]),
    ),
    emitter: { emit: vi.fn(() => ({ defaultPrevented: false })) },
    navigateToTab: vi.fn(),
  };
}

function inRoom(ui: ReactElement, { open }: Readonly<{ open: boolean }> = { open: true }) {
  const view = render(
    onScreen(
      <Sidebar.Root collapsible="rail" open={open} size="sm">
        {ui}
      </Sidebar.Root>,
    ),
  );
  const room = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(room ?? view.container, { width: 1180, height: 820 });
}

describe('<TabSidebar>', () => {
  it('lists every destination by its title', () => {
    inRoom(<TabSidebar {...tabs('index')} />);

    for (const title of ['nav.home', 'nav.search', 'nav.films', 'nav.series', 'nav.myList']) {
      expect(screen.getByRole('link', { name: title })).toBeDefined();
    }
  });

  it('draws the account as the signed-in profile at its foot', () => {
    inRoom(<TabSidebar {...tabs('index')} />);

    expect(screen.getByRole('link', { name: 'Ana, nav.account' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'nav.account' })).toBeNull();
  });

  it('marks the tab shown as the current page', () => {
    inRoom(<TabSidebar {...tabs('films')} />);

    expect(screen.getByRole('link', { name: 'nav.films' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('link', { name: 'nav.home' }).getAttribute('aria-current')).toBeNull();
  });

  it('opens the tab pressed', () => {
    const bar = tabs('index');
    inRoom(<TabSidebar {...bar} />);

    fireEvent.click(screen.getByRole('link', { name: 'nav.series' }));

    expect(bar.navigateToTab).toHaveBeenCalledWith(keyOf('series'));
  });

  it('opens the account from the profile at its foot', () => {
    const bar = tabs('index');
    inRoom(<TabSidebar {...bar} />);

    fireEvent.click(screen.getByRole('link', { name: 'Ana, nav.account' }));

    expect(bar.navigateToTab).toHaveBeenCalledWith(keyOf('profile'));
  });

  it('keeps every name on the rail it folds to', () => {
    inRoom(<TabSidebar {...tabs('index')} />, { open: false });

    expect(screen.getByText('nav.search')).toBeDefined();
    expect(screen.getByText('Ana')).toBeDefined();
  });

  it('leaves the foot empty for a navigator with no account tab', () => {
    inRoom(<TabSidebar {...tabs('index', ['index', 'search'])} />);

    expect(screen.getByRole('link', { name: 'nav.search' })).toBeDefined();
    expect(screen.queryByText('Ana')).toBeNull();
  });
});
