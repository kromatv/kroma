import { expect, it, vi } from 'vitest';

const rn = vi.hoisted(() => ({ os: 'linux', isTV: true, exitApp: vi.fn() }));
vi.mock('react-native', () => ({
  BackHandler: { exitApp: rn.exitApp },
  Platform: {
    get OS() {
      return rn.os;
    },
    get isTV() {
      return rn.isTV;
    },
  },
}));

import { canCloseApp, closeApp } from './close-app';

it.each(['linux', 'macos', 'windows'])('offers to close the app on %s', (os) => {
  rn.os = os;

  expect(canCloseApp()).toBe(true);
});

it.each(['android', 'ios', 'tizen', 'webos', 'web'])('leaves closing to the system on %s', (os) => {
  rn.os = os;

  expect(canCloseApp()).toBe(false);
});

it('leaves closing to the browser of a computer', () => {
  rn.os = 'macos';
  rn.isTV = false;

  expect(canCloseApp()).toBe(false);
});

it('ends the app', () => {
  closeApp();

  expect(rn.exitApp).toHaveBeenCalledOnce();
});
