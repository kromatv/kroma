import { describe, expect, it } from 'vitest';
import { reasonKey } from '#admin/features/sign-in/sign-in-reasons';

describe('reasonKey', () => {
  it('names the message of a failure the page has words for', () => {
    expect(reasonKey('token.audience')).toBe('sso.reason.token.audience');
    expect(reasonKey('discovery.algorithm')).toBe('sso.reason.discovery.algorithm');
  });

  it('has no words for a code it does not know', () => {
    expect(reasonKey('exchange.server_error')).toBeNull();
    expect(reasonKey('')).toBeNull();
  });
});
