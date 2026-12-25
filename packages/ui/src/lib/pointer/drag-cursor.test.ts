import { describe, expect, it } from 'vitest';
import { holdCursor } from './drag-cursor';

describe('holdCursor with no document to take', () => {
  it('takes nothing, and gives back a release that does nothing', () => {
    const release = holdCursor('horizontal');
    expect(release).toBeTypeOf('function');
    expect(() => release()).not.toThrow();
  });
});
