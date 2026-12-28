import { registerRootComponent } from 'expo';
import { expect, it, vi } from 'vitest';
import { App } from './src/app.component';

vi.mock('expo', () => ({ registerRootComponent: vi.fn() }));
vi.mock('./src/app.component', () => ({ App: () => null }));

it('opens on the workbench, the one page the installed app has', async () => {
  await import('./kit');

  expect(vi.mocked(registerRootComponent).mock.calls).toEqual([[App]]);
});
