import { afterEach, expect, it } from 'vitest';
import { config } from 'zod';

afterEach(() => {
  config({ jitless: undefined });
});

it('writes no code for the schemas of the phone app', async () => {
  await import('./plain-schemas');

  expect(config().jitless).toBe(true);
});
