import { KromaApiError } from '@kromatv/client';
import { describe, expect, it } from 'vitest';
import { pinLockout } from './pin-lockout';

const refused = (status: number, body?: unknown) => new KromaApiError(status, 'no', body);

describe('pinLockout', () => {
  it('reads how long the server asks to wait', () => {
    expect(pinLockout(refused(429, { retryAfter: 45 }))).toBe(45);
  });

  it('is half a minute when the server does not say', () => {
    expect(pinLockout(refused(429))).toBe(30);
  });

  it('is nothing for a wrong PIN', () => {
    expect(pinLockout(refused(401, { retryAfter: 45 }))).toBeNull();
  });

  it('is nothing for a failure that is not an answer', () => {
    expect(pinLockout({ status: 429 })).toBeNull();
  });
});
