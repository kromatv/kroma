// @vitest-environment jsdom

import type { TileHold } from '@kromatv/app';
import { ItemId } from '@kromatv/client/media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuickAction, QuickActions } from './quick-actions.hook';

const ran = vi.hoisted(() => vi.fn());
const ground = vi.hoisted(() => ({ paper: false, colors: { bg: '#0A0A0C' } }));

vi.mock('@expo/ui/swift-ui', async () => {
  const { createElement } = await import('react');
  const part =
    (role: string) =>
    ({ children }: Readonly<{ children?: ReactNode }>) =>
      createElement('div', { 'data-part': role }, children);
  const ContextMenu = Object.assign(part('menu'), {
    Trigger: part('trigger'),
    Items: part('items'),
  });
  return {
    Host: ({ children, colorScheme }: Readonly<{ children: ReactNode; colorScheme: string }>) => (
      <div data-part="host" data-scheme={colorScheme}>
        {children}
      </div>
    ),
    ContextMenu,
    ControlGroup: part('row'),
    Group: ({ children, modifiers }: Readonly<{ children: ReactNode; modifiers: object[] }>) => (
      <div data-part="group" data-modifiers={JSON.stringify(modifiers)}>
        {children}
      </div>
    ),
    RNHostView: part('hosted'),
    Section: part('section'),
    Button: ({ label, onPress }: Readonly<{ label: string; onPress: () => void }>) => (
      <button type="button" onClick={onPress}>
        {label}
      </button>
    ),
  };
});
vi.mock('@expo/ui/swift-ui/modifiers', () => ({
  background: (fill: string, shape: object) => ({ fill, shape }),
  contentShape: (shape: object, kind: string) => ({ shape, kind }),
  shapes: { roundedRectangle: (shape: object) => shape },
}));
vi.mock('@kromatv/ui/kit', () => ({
  useTheme: () => ground,
  onPaper: (theme: { paper: boolean }) => theme.paper,
}));
vi.mock('#mobile/lib/theme', () => ({ radius: { sm: 6 } }));

const action = (id: string): QuickAction => ({
  id,
  label: `say ${id}`,
  icon: 'flag',
  symbol: 'flag',
  on: false,
  run: () => ran(id),
});

const FULL: QuickActions = {
  name: 'Dune',
  lead: action('play'),
  rating: [action('not-for-me'), action('like'), action('love')],
  marks: [action('list'), action('watched')],
  report: action('report'),
};

const actions = { current: FULL };

vi.mock('./quick-actions.hook', () => ({ useQuickActions: () => actions.current }));

const { TitleMenu } = await import('./title-menu.component.ios');

const DUNE = { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' } as const;

function drawMenu() {
  const handed: (TileHold | undefined)[] = [];
  const { container } = render(
    <TitleMenu title={DUNE}>
      {(hold) => {
        handed.push(hold);
        return <span>Dune poster</span>;
      }}
    </TitleMenu>,
  );
  return { container, handed };
}

const labels = (scope: Element | null) =>
  [...(scope?.querySelectorAll('button') ?? [])].map((button) => button.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  ground.paper = false;
  actions.current = FULL;
});
afterEach(cleanup);

describe('a held tile on iOS', () => {
  it('draws the tile inside the trigger the system lifts', () => {
    const { container } = drawMenu();

    expect(container.querySelector('[data-part="trigger"]')?.textContent).toBe('Dune poster');
  });

  it('ends a tap where the lift begins, the menu left to the system', () => {
    const { handed } = drawMenu();

    expect(handed.map((hold) => hold?.delayLongPress)).toEqual([150]);
    expect(handed[0]?.onLongPress()).toBeUndefined();
    expect(ran).not.toHaveBeenCalled();
  });

  it('lifts the tile on the page color, in the shape it is drawn in', () => {
    const { container } = drawMenu();

    const group = container.querySelector('[data-part="group"]');
    expect(JSON.parse(group?.getAttribute('data-modifiers') ?? '[]')).toEqual([
      { fill: '#0A0A0C', shape: { cornerRadius: 6 } },
      { shape: { cornerRadius: 6 }, kind: 'contextMenuPreview' },
    ]);
  });

  it('lists the actions in sections, the reactions on one row', () => {
    const { container } = drawMenu();

    const sections = [...container.querySelectorAll('[data-part="items"] > *')];
    expect(sections.map((section) => section.getAttribute('data-part'))).toEqual([
      'section',
      'row',
      'section',
      'section',
    ]);
    expect(sections.map(labels)).toEqual([
      ['say play'],
      ['say not-for-me', 'say like', 'say love'],
      ['say list', 'say watched'],
      ['say report'],
    ]);
  });

  it('leaves the reaction row out where the title takes none', () => {
    actions.current = { ...actions.current, rating: [] };

    const { container } = drawMenu();

    expect(container.querySelector('[data-part="row"]')).toBeNull();
  });

  it('runs the action a menu item stands for', () => {
    drawMenu();

    fireEvent.click(screen.getByRole('button', { name: 'say watched' }));

    expect(ran).toHaveBeenCalledWith('watched');
  });

  it('draws the menu light on a light ground and dark otherwise', () => {
    ground.paper = true;
    const { container } = drawMenu();

    expect(container.querySelector('[data-part="host"]')?.getAttribute('data-scheme')).toBe(
      'light',
    );
  });
});
