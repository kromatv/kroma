import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { failure, printable } from './deliver';

let logged: MockInstance<typeof console.error>;

beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockReturnValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const coded = (code: string) => Object.assign(new Error('no'), { code });

describe('what a failed delivery means to the server', () => {
  it.each([
    [coded('E_RECIPIENT_SUPPRESSED'), 410, 'address suppressed'],
    [coded('E_RATE_LIMIT_EXCEEDED'), 429, 'the mail service is throttling'],
    [coded('E_DAILY_LIMIT_EXCEEDED'), 429, 'the mail service is throttling'],
    [coded('E_DELIVERY_FAILED'), 502, 'upstream mail service failed'],
    [new Error('no code'), 502, 'upstream mail service failed'],
    ['a bare word', 502, 'upstream mail service failed'],
    [null, 502, 'upstream mail service failed'],
  ])('is read off its code: %s', (thrown, status, error) => {
    expect(failure(thrown)).toEqual({ status, error });
  });

  it('leaves one line in the logs, with the code and no control character', () => {
    failure(Object.assign(new Error('bounced\r\nBcc: x'), { code: 'E_DELIVERY_FAILED' }));

    expect(logged.mock.calls).toEqual([
      ['{"event":"relay.rejected","code":"E_DELIVERY_FAILED","message":"Error: bouncedBcc: x"}'],
    ]);
  });
});

describe('a reason that can be printed', () => {
  it('is short and plain ASCII', () => {
    expect(printable('é\u0000ok')).toBe('ok');
    expect(printable('x'.repeat(500))).toHaveLength(200);
  });
});
