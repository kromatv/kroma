// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const tab = vi.hoisted(() => ({ walk: vi.fn() }));
vi.mock('./focus-tab', () => ({ walkTab: tab.walk }));

import { createFocusServices } from './focus-services';

let services = createFocusServices(true);
const mirrorFocus = (view: unknown) => services.mirror.mirrorFocus(view);

function mount() {
  const handle = vi.fn();
  const stop = services.remote.subscribe(handle);
  return { handle, stop: stop ?? (() => undefined) };
}

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init });
  document.dispatchEvent(event);
  return event;
}

function focus(tag: string, editable = false) {
  const el = document.createElement(tag);
  if (editable) {
    el.setAttribute('contenteditable', 'true');
  }
  if (tag === 'BUTTON' || tag === 'button') {
    el.setAttribute('tabindex', '0');
  }
  document.body.append(el);
  const blur = vi.spyOn(el, 'blur');
  Object.defineProperty(document, 'activeElement', { value: el, configurable: true });
  if (editable) {
    Object.defineProperty(el, 'isContentEditable', { value: true });
  }
  return { el, blur };
}

beforeEach(() => {
  services = createFocusServices(true);
  document.body.innerHTML = '';
  tab.walk.mockClear();
  Reflect.deleteProperty(document, 'activeElement');
});

function legacyPress(keyCode: number) {
  const event = new KeyboardEvent('keydown', { cancelable: true });
  Object.defineProperty(event, 'key', { value: undefined });
  Object.defineProperty(event, 'keyCode', { value: keyCode });
  document.dispatchEvent(event);
  return event;
}

// No `KeyboardEvent.key` below Chrome 51, nor from Samsung's simulator remote.
describe('a remote that sends only a keyCode', () => {
  it.each([
    [37, 'left'],
    [38, 'up'],
    [39, 'right'],
    [40, 'down'],
    [13, 'enter'],
  ])('drives the navigator from keyCode %i', (code, direction) => {
    const { handle, stop } = mount();
    legacyPress(code);
    stop();
    expect(handle).toHaveBeenCalledWith(direction);
  });

  it('still walks reading order on a bare Tab keyCode', () => {
    const { stop } = mount();
    legacyPress(9);
    stop();
    expect(tab.walk).toHaveBeenCalled();
  });

  it('leaves a keyCode alone when the engine did report a key', () => {
    const { handle, stop } = mount();
    const event = new KeyboardEvent('keydown', { key: 'Unidentified', cancelable: true });
    Object.defineProperty(event, 'keyCode', { value: 40 });
    document.dispatchEvent(event);
    stop();
    expect(handle).not.toHaveBeenCalled();
  });

  it('ignores a keyCode that is not on the remote', () => {
    const { handle, stop } = mount();
    legacyPress(65);
    stop();
    expect(handle).not.toHaveBeenCalled();
  });
});

describe('arrow keys', () => {
  it.each([
    ['ArrowUp', 'up'],
    ['ArrowDown', 'down'],
    ['ArrowLeft', 'left'],
    ['ArrowRight', 'right'],
    ['Enter', 'enter'],
  ])('drives the navigator on %s', (key, direction) => {
    const { handle, stop } = mount();
    press(key);
    expect(handle).toHaveBeenCalledWith(direction);
    stop();
  });

  it.each([
    ['Up', 'up'],
    ['Down', 'down'],
    ['Left', 'left'],
    ['Right', 'right'],
  ])('accepts %s, which is how Tizen and webOS spell it', (key, direction) => {
    const { handle, stop } = mount();
    press(key);
    expect(handle).toHaveBeenCalledWith(direction);
    stop();
  });

  it('releases the press when Enter comes back up', () => {
    const { handle, stop } = mount();

    press('Enter');
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));

    expect(handle.mock.calls).toEqual([['enter'], ['release']]);
    stop();
  });

  it('swallows the auto-repeat of a held OK, so a hold cannot fire what it opens', () => {
    const { handle, stop } = mount();

    press('Enter');
    const repeat = press('Enter', { repeat: true });

    expect(handle.mock.calls).toEqual([['enter']]);
    expect(repeat.defaultPrevented).toBe(true);
    stop();
  });

  it('releases nothing when another key comes back up', () => {
    const { handle, stop } = mount();

    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown' }));

    expect(handle).not.toHaveBeenCalled();
    stop();
  });

  it('takes the key from the browser', () => {
    const { stop } = mount();
    expect(press('ArrowDown').defaultPrevented).toBe(true);
    stop();
  });

  it('ignores a key that is not the remote', () => {
    const { handle, stop } = mount();
    const event = press('a');
    expect(handle).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    stop();
  });

  it('stops listening once the navigator unsubscribes', () => {
    const { handle, stop } = mount();
    stop();
    press('ArrowDown');
    expect(handle).not.toHaveBeenCalled();
  });
});

describe('the stray focus a click leaves behind', () => {
  it('blurs a control the navigator does not own', () => {
    const { blur } = focus('button');
    const { stop } = mount();
    press('ArrowDown');
    expect(blur).toHaveBeenCalled();
    stop();
  });

  it.each(['input', 'textarea', 'select'])('leaves a %s alone: the caret belongs there', (tag) => {
    const { blur } = focus(tag);
    const { stop } = mount();
    press('ArrowDown');
    expect(blur).not.toHaveBeenCalled();
    stop();
  });

  it('leaves a contenteditable alone for the same reason', () => {
    const { blur } = focus('div', true);
    const { stop } = mount();
    press('ArrowDown');
    expect(blur).not.toHaveBeenCalled();
    stop();
  });

  it('leaves the control the navigator handed the focus to', () => {
    const el = document.createElement('div');
    el.tabIndex = -1;
    document.body.append(el);
    mirrorFocus(el);
    const blur = vi.spyOn(el, 'blur');
    const { stop } = mount();

    press('ArrowDown');

    expect(blur).not.toHaveBeenCalled();
    stop();
  });

  it('does nothing when the focus is already nowhere', () => {
    const { handle, stop } = mount();
    // jsdom parks the focus on <body>.
    expect(() => press('ArrowDown')).not.toThrow();
    expect(handle).toHaveBeenCalledWith('down');
    stop();
  });
});

describe('Tab', () => {
  it('walks reading order through the navigator, never the browser', () => {
    const { handle, stop } = mount();
    const event = press('Tab');
    expect(event.defaultPrevented).toBe(true);
    expect(tab.walk).toHaveBeenCalledTimes(1);
    expect(tab.walk.mock.calls[0]?.[0]).toBe(handle);
    expect(tab.walk.mock.calls[0]?.[2]).toBe(false);
    expect(handle).not.toHaveBeenCalled();
    stop();
  });

  it('walks backwards on Shift+Tab', () => {
    const { stop } = mount();
    press('Tab', { shiftKey: true });
    expect(tab.walk.mock.calls[0]?.[2]).toBe(true);
    stop();
  });

  it('drops the stray focus first, so the walk starts from the ring', () => {
    const { blur } = focus('button');
    const { stop } = mount();
    press('Tab');
    expect(blur).toHaveBeenCalled();
    stop();
  });
});
