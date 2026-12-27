import { expect, it } from 'vitest';
import { tryStorage } from './try-storage';

it('answers what the storage holds, and nothing where it cannot be read', () => {
  expect(tryStorage(() => 'open')).toBe('open');
  expect(tryStorage(() => JSON.parse('not json'))).toBeNull();
});
