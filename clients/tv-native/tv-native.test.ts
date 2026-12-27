import { expect, it, vi } from 'vitest';

const registerRootComponent = vi.hoisted(() => vi.fn());
vi.mock('expo', () => ({ registerRootComponent }));
vi.mock('./src/app.component', () => ({ App: 'the television app' }));

it('boots the television app', async () => {
  await import('./tv-native');

  expect(registerRootComponent).toHaveBeenCalledExactlyOnceWith('the television app');
});
