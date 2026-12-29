import { expect, it } from 'vitest';
import { useDragGuard } from './drag-guard.hook';

it('guards nothing where there is no link to follow', () => {
  expect(useDragGuard({ current: null })).toBeUndefined();
});
