import { describe, expect, it } from 'vitest';
import { callRefusal } from './call-refusal';

describe('callRefusal', () => {
  it.each([
    ['NotFoundError', 'missing'],
    ['OverconstrainedError', 'missing'],
    ['NotReadableError', 'busy'],
    ['AbortError', 'busy'],
    ['NotAllowedError', 'refused'],
  ])('reads %s as %s', (name, refusal) => {
    expect(callRefusal({ name }, 'refused')).toBe(refusal);
  });

  it('says what the platform says for an error with no name', () => {
    expect(callRefusal('broken', 'settings')).toBe('settings');
  });
});
