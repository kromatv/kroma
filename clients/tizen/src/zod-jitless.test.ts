import { expect, it } from 'vitest';
import { config } from 'zod';

it('keeps zod from building functions, which an old engine refuses', async () => {
  await import('./zod-jitless');

  expect(config().jitless).toBe(true);
});
