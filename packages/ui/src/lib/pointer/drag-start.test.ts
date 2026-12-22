import { describe, expect, it } from 'vitest';
import { DRAGS_AT_ONCE } from './drag-start';

describe('DRAGS_AT_ONCE', () => {
  it('takes a drag as the pointer goes down in a browser, where a mouse can leave at once', () => {
    expect(DRAGS_AT_ONCE).toBe(true);
  });
});
