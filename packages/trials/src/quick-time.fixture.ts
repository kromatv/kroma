import { beforeEach, vi } from 'vitest';

vi.mock('node:timers/promises', () => ({
  setTimeout: async (ms: number) => {
    vi.setSystemTime(Date.now() + ms);
  },
}));

/** Makes each wait of the tests of a file pass at once, on the clock too. */
export function quickTime(): void {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
}
