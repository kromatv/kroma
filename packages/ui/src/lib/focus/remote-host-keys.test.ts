import { Directions } from '@kromatv/spatial-nav';
import type { TVKeyEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { hostKeyDown, hostKeyUp } from './remote-host-keys';

function remote({ repeats = false }: { repeats?: boolean } = {}) {
  const typed = vi.fn();
  const pressed = vi.fn();
  return {
    enabled: true,
    typists: { join: vi.fn(), type: typed, take: vi.fn(() => false) },
    remoteKeys: new Set([pressed]),
    okRepeats: vi.fn(() => repeats),
    okReleased: vi.fn(),
    subscribe: vi.fn(),
    stepRing: vi.fn(),
    postRemoteDirection: vi.fn(),
    typed,
    pressed,
  };
}

const key = (code: string, over: Partial<TVKeyEvent> = {}): TVKeyEvent => ({
  code,
  key: code,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...over,
});

describe('a key going down on the Android host', () => {
  it.each([
    ['ArrowUp', Directions.UP, 'Up'],
    ['ArrowDown', Directions.DOWN, 'Down'],
    ['ArrowLeft', Directions.LEFT, 'Left'],
    ['ArrowRight', Directions.RIGHT, 'Right'],
    ['Enter', Directions.ENTER, 'Enter'],
  ])('%s steps the ring and reaches the player', (code, direction, word) => {
    const to = remote();

    hostKeyDown(to, key(code), null);

    expect(to.stepRing.mock.calls).toEqual([[direction, 'host', null]]);
    expect(to.pressed.mock.calls).toEqual([[word]]);
    expect(to.typed).not.toHaveBeenCalled();
  });

  it('presses once for an OK that repeats, while a held arrow goes on stepping', () => {
    const to = remote({ repeats: true });

    hostKeyDown(to, key('Enter'), null);
    hostKeyDown(to, key('ArrowDown'), null);

    expect(to.stepRing.mock.calls).toEqual([[Directions.DOWN, 'host', null]]);
    expect(to.pressed.mock.calls).toEqual([['Enter'], ['Down']]);
  });

  it.each(['a', 'Backspace'])('types "%s"', (letter) => {
    const to = remote();

    hostKeyDown(to, key('Key', { key: letter }), null);

    expect(to.typed.mock.calls).toEqual([[letter]]);
    expect(to.stepRing).not.toHaveBeenCalled();
  });

  it.each([
    ['a shortcut with Alt', { key: 'a', altKey: true }],
    ['a shortcut with Ctrl', { key: 'a', ctrlKey: true }],
    ['a shortcut with Meta', { key: 'a', metaKey: true }],
    ['a key with a name', { key: 'Shift' }],
  ])('types nothing for %s', (_what, over) => {
    const to = remote();

    hostKeyDown(to, key('Key', over), null);

    expect(to.typed).not.toHaveBeenCalled();
  });
});

describe('a key coming up on the Android host', () => {
  it('releases the press of an OK', () => {
    const to = remote();

    hostKeyUp(to, key('Enter'), null);

    expect(to.okReleased).toHaveBeenCalledTimes(1);
    expect(to.stepRing.mock.calls).toEqual([[Directions.RELEASE, 'host', null]]);
  });

  it.each(['ArrowUp', 'KeyA'])('says nothing for %s', (code) => {
    const to = remote();

    hostKeyUp(to, key(code), null);

    expect(to.okReleased).not.toHaveBeenCalled();
    expect(to.stepRing).not.toHaveBeenCalled();
  });
});
