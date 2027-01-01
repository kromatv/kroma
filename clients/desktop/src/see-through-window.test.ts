import { expect, it } from 'vitest';
import onMac from '../src-tauri/tauri.macos.conf.json';
import onWindows from '../src-tauri/tauri.windows.conf.json';

it.each([
  ['Windows', onWindows],
  ['macOS', onMac],
])('lets the film under the page show through the window on %s', (_system, { app }) => {
  const seeThrough = app.windows.map(({ transparent }) => transparent);

  expect(seeThrough).toEqual([true]);
});
