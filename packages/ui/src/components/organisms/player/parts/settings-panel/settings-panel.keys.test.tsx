// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import { fakeController } from '#ui/components/organisms/player/player.fixture';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import { onScreen } from '#ui/testing';
import { SettingsPanel } from './settings-panel.component';
import { genBundle, panelProps } from './settings-panel.fixture';

afterEach(cleanup);

const SPOKEN = 'Spoken language to transcribe';

function open(over: Parameters<typeof panelProps>[0] = {}) {
  const ref = createRef<PanelHandle>();
  const onClose = vi.fn();
  render(
    onScreen(
      <SettingsPanel
        {...panelProps({ controller: fakeController(), onClose, ...over })}
        ref={ref}
      />,
      { remote: true },
    ),
  );
  const back = (key: RemoteKey = 'Back') => {
    let taken: boolean | undefined;
    act(() => {
      taken = ref.current?.onKey(key);
    });
    return taken;
  };
  return { back, onClose };
}

function press(key: string) {
  act(() => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  });
}

const focused = () => document.activeElement?.getAttribute('aria-label');

function walkTo(name: string) {
  for (let step = 0; step < 14 && focused() !== name; step += 1) {
    press('ArrowDown');
  }
}

describe('the player settings under a remote', () => {
  it('opens on the first row', () => {
    open();

    expect(focused()).toBe('Quality');
  });

  it('walks the rows in the order they are drawn', () => {
    open();

    press('ArrowDown');
    press('ArrowDown');

    expect(focused()).toBe('Audio filters');
  });

  it('opens a sub-view on the value it stands at', () => {
    open({ controller: fakeController({ rate: 1.5 }) });
    walkTo('Speed');

    press('Enter');

    expect(focused()).toBe('1.5×');
  });

  it('opens the menu on its first row again after a sub-view', () => {
    const { back } = open();
    walkTo('Speed');
    press('Enter');

    back();

    expect(focused()).toBe('Quality');
  });

  it('steps back from a sub-view to the menu, and from the menu out', () => {
    const { back, onClose } = open({ initialView: 'speed' });

    expect(back()).toBe(true);

    expect(screen.getByText('Settings')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    expect(back()).toBe(true);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('puts the subtitle maker away before it leaves the subtitles', () => {
    const { back } = open({
      initialView: 'subtitles',
      subtitleGen: genBundle({ canCreate: true, caps: { transcribe: true, translate: true } }),
    });
    act(() => screen.getByLabelText('Create a missing subtitle').click());
    expect(screen.getByText(SPOKEN)).toBeTruthy();

    expect(back()).toBe(true);

    expect(screen.queryByText(SPOKEN)).toBeNull();
    expect(screen.getByLabelText('Create a missing subtitle')).toBeTruthy();

    back();

    expect(screen.getByText('Settings')).toBeTruthy();
  });

  it('leaves every other key to the player', () => {
    const { back, onClose } = open({
      initialView: 'subtitles',
      subtitleGen: genBundle({ canCreate: true, caps: { transcribe: true, translate: true } }),
    });
    act(() => screen.getByLabelText('Create a missing subtitle').click());

    expect(back('PlayPause')).toBe(false);

    expect(screen.getByText(SPOKEN)).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('returns to the menu from the arrow above a sub-view', () => {
    open({ initialView: 'speed' });

    act(() => screen.getByLabelText('Back').click());

    expect(screen.getByText('Settings')).toBeTruthy();
  });
});
