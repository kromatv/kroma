import { act, fireEvent, render, screen } from '@testing-library/react';
import { type ComponentProps, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import { ON_SCREEN } from '#ui/components/organisms/player/lib/on-screen.fixture';
import { fakeTileAt } from '#ui/components/organisms/player/player.fixture';
import { pressFocused as press } from '#ui/remote-keys.fixture';
import { onScreen } from '#ui/testing';
import { SettingsPanel } from './settings-panel.component';
import { controller, panelProps } from './settings-panel.fixture';

type Panel = Partial<ComponentProps<typeof SettingsPanel>>;

function open(over: Panel = {}) {
  const ref = createRef<PanelHandle>();
  const player = controller({ cur: 164, seekTo: vi.fn() });
  const onClose = vi.fn();
  render(
    onScreen(
      <SettingsPanel
        {...panelProps({ controller: player, onClose, onScreen: ON_SCREEN, ...over })}
        ref={ref}
      />,
      { remote: true },
    ),
  );
  const back = () => {
    act(() => {
      ref.current?.onKey('Back');
    });
  };
  return { player, onClose, back };
}

const row = (name: string) => screen.getByRole('button', { name });
const rows = () => screen.getAllByRole('button').map((each) => each.getAttribute('aria-label'));
const focused = () => document.activeElement?.getAttribute('aria-label');

describe('who is on screen, in the player settings', () => {
  it('offers no row for a film nobody was found in', () => {
    open({ onScreen: { cast: [], songs: [] } });

    expect(rows()).not.toContain('On screen');
  });

  it('lists this moment first, then the rest of the film', () => {
    open();

    fireEvent.click(row('On screen'));

    expect(rows().slice(-5)).toEqual([
      'Ada Moreau',
      'Tomas Reyes',
      'Paper Boats',
      'June Park',
      'Last Ferry',
    ]);
    expect(row('Ada Moreau').textContent).toContain('Inspector Vane');
    expect(row('Paper Boats').textContent).toContain('The Lanterns · 2:00');
  });

  it('says that nobody is known at a moment that has no one', () => {
    open({ initialView: 'onScreen', controller: controller({ cur: 1_190 }) });

    expect(screen.getByText('Nobody recognized right now.')).toBeTruthy();
  });

  it('goes to the start of a song and closes on the picture', () => {
    const { player, onClose } = open({ initialView: 'onScreen' });

    fireEvent.click(row('Last Ferry'));

    expect(player.seekTo).toHaveBeenCalledWith(900);
    expect(onClose).toHaveBeenCalled();
  });

  it('shows every scene of a person with its picture, and goes to the one picked', () => {
    const { player, onClose } = open({
      initialView: 'onScreen',
      tileAt: fakeTileAt(['still.jpg']),
    });
    fireEvent.click(row('Ada Moreau'));

    const scene = row('10:00');
    fireEvent.click(scene);

    expect(row('1:00').getAttribute('aria-pressed')).toBe('true');
    expect(scene.querySelector('img')).not.toBeNull();
    expect(player.seekTo).toHaveBeenCalledWith(600);
    expect(onClose).toHaveBeenCalled();
  });

  it('opens the page of a person only where the host has one', () => {
    const onPerson = vi.fn();
    open({ initialView: 'onScreen', onPerson });
    fireEvent.click(row('June Park'));

    fireEvent.click(row('See their page'));

    expect(onPerson).toHaveBeenCalledWith(ON_SCREEN.cast[2]);
  });

  it('has no row for a page the host cannot open', () => {
    open({ initialView: 'onScreen' });

    fireEvent.click(row('June Park'));

    expect(rows()).not.toContain('See their page');
  });

  it('goes back from a person to the list, on them', () => {
    const { back, onClose } = open({ initialView: 'onScreen' });
    press('ArrowDown', 'Enter');
    const inside = focused();

    back();

    expect(inside).toBe('2:00');
    expect(focused()).toBe('Tomas Reyes');
    expect(onClose).not.toHaveBeenCalled();
  });
});
