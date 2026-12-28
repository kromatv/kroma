import type { TileHold } from '@kromatv/app';
import { ItemId } from '@kromatv/client/media';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HeldGroup } from '../../../modules/held-menu';
import type { QuickAction, QuickActions } from './quick-actions.hook';

interface HeldMenuProps {
  fill: string;
  corner: number;
  dark: boolean;
  onHold: () => void;
  children: ReactNode;
}

interface HeldMenuItemsProps {
  groups: readonly HeldGroup[];
  onPick: (event: { nativeEvent: { id: string } }) => void;
}

const ran = vi.hoisted(() => vi.fn());
const asked = vi.hoisted(() => vi.fn());
const system = vi.hoisted(() => ({ pick: (_id: string) => {} }));
const views = vi.hoisted(() => ({
  HeldMenuView: ({ children, fill, corner, dark, onHold }: Readonly<HeldMenuProps>) => (
    <div data-part="menu" data-fill={fill} data-corner={corner} data-dark={dark}>
      <button type="button" onClick={onHold}>
        the system lifts
      </button>
      {children}
    </div>
  ),
  HeldMenuItemsView: ({ groups, onPick }: Readonly<HeldMenuItemsProps>) => {
    system.pick = (id) => onPick({ nativeEvent: { id } });
    return groups.map(({ row, actions: listed }) => (
      <div key={listed[0]?.id} data-part={row ? 'row' : 'section'}>
        {listed.map(({ id, label, symbol }) => (
          <button type="button" key={id} data-symbol={symbol} onClick={() => system.pick(id)}>
            {label}
          </button>
        ))}
      </div>
    ));
  },
}));

vi.mock('expo', () => ({
  requireNativeView: (_module: string, view: keyof typeof views) => views[view],
}));
vi.mock('@kromatv/ui/kit', () => ({
  useTheme: () => ({ colors: { bg: '#0A0A0C' } }),
  useGround: () => 'dark',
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

vi.mock('./quick-actions.hook', () => ({
  useQuickActions: (title: { name: string }) => {
    asked(title.name);
    return actions.current;
  },
}));

const { TitleMenu } = await import('./title-menu.component.ios');

const DUNE = { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' } as const;

function drawTile() {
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

function holdTile() {
  const drawn = drawTile();
  fireEvent.click(screen.getByRole('button', { name: 'the system lifts' }));
  return drawn;
}

const labels = (scope: Element | null) =>
  [...(scope?.querySelectorAll('button') ?? [])].map((button) => button.textContent);

beforeEach(() => {
  actions.current = FULL;
});

describe('a tile on iOS', () => {
  it('works no action out until it is held', () => {
    const { container } = drawTile();

    expect(container.querySelector('[data-part="menu"]')?.textContent).toContain('Dune poster');
    expect(asked).not.toHaveBeenCalled();
  });

  it('lifts on the page color, in the shape it is drawn in', () => {
    const { container } = drawTile();

    const menu = container.querySelector('[data-part="menu"]');
    expect(menu?.getAttribute('data-fill')).toBe('#0A0A0C');
    expect(menu?.getAttribute('data-dark')).toBe('true');
    expect(menu?.getAttribute('data-corner')).toBe('6');
  });

  it('ends a tap where the lift begins and has the menu ready for it', () => {
    const { handed } = drawTile();

    act(() => handed[0]?.onLongPress());

    expect(handed[0]?.delayLongPress).toBe(150);
    expect(screen.getByRole('button', { name: 'say play' })).toBeDefined();
    expect(ran).not.toHaveBeenCalled();
  });

  it('lists the actions of its title in sections, the reactions on one row', () => {
    const { container } = holdTile();

    const sections = [...container.querySelectorAll('[data-part="section"], [data-part="row"]')];
    expect(asked).toHaveBeenCalledWith('Dune');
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

  it('gives each line its symbol', () => {
    holdTile();

    const line = screen.getByRole('button', { name: 'say report' });
    expect(line.getAttribute('data-symbol')).toBe('flag');
  });

  it('leaves the reaction row out where the title takes none', () => {
    actions.current = { ...actions.current, rating: [] };

    const { container } = holdTile();

    expect(container.querySelector('[data-part="row"]')).toBeNull();
  });

  it.each(['play', 'love', 'watched', 'report'])('runs %s once picked', (id) => {
    holdTile();

    fireEvent.click(screen.getByRole('button', { name: `say ${id}` }));

    expect(ran.mock.calls).toEqual([[id]]);
  });

  it('does nothing for a line that left the menu while it was open', () => {
    holdTile();

    expect(() => system.pick('info')).not.toThrow();

    expect(ran).not.toHaveBeenCalled();
  });
});
