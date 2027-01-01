import { expect, it } from 'vitest';
import onWindows from '../src-tauri/tauri.windows.conf.json';

it('lets the film under the page show on Windows, over a window that hides the desktop', () => {
  const windows = onWindows.app.windows.map(({ backgroundColor, transparent }) => ({
    backgroundColor,
    transparent,
  }));

  expect(windows).toEqual([{ backgroundColor: '#00000000', transparent: false }]);
});
