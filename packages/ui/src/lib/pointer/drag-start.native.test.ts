import { describe, expect, it } from 'vitest';
import { DRAGS_AT_ONCE } from './drag-start';

describe('DRAGS_AT_ONCE', () => {
  it('leaves a touch to the control it began on until it moves', () => {
    expect(DRAGS_AT_ONCE).toBe(false);
  });
});
