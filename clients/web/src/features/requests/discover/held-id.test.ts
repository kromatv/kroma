import { describe, expect, it } from 'vitest';
import { heldId } from './held-id';

describe('the library id of a title to discover', () => {
  it('is known once the library holds it', () => {
    expect(heldId({ inLibrary: true, localId: 'm1' })).toBe('m1');
  });

  it('is null until then', () => {
    expect(heldId({ inLibrary: false, localId: 'm1' })).toBeNull();
    expect(heldId({ inLibrary: true, localId: null })).toBeNull();
    expect(heldId({ inLibrary: true, localId: '' })).toBeNull();
  });
});
