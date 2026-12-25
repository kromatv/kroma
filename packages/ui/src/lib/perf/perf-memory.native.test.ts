import { describe, expect, it } from 'vitest';
import { readMemory } from './perf-memory';

describe('readMemory (native)', () => {
  it('reports nothing rather than something misleading', () => {
    expect(readMemory()).toBeNull();
  });
});
