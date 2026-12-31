import { beforeEach, vi } from 'vitest';

vi.mock('node:timers/promises', () => ({
  setTimeout: async (ms: number) => {
    vi.setSystemTime(Date.now() + ms);
  },
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
});
