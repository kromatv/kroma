import { KromaApiError } from '@kromatv/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/offline/offline-pin', () => ({ forgetOfflinePin: vi.fn() }));
vi.mock('#mobile/lib/storage', () => ({ deletePinBehindBiometrics: vi.fn() }));

const { asksForPin, isRefusal } = await import('./refusal');

const answer = (status: number, body: Record<string, unknown> = {}) =>
  new KromaApiError(status, JSON.stringify(body), body);

describe('an answer to an access token', () => {
  it.each([
    { said: 'a 401', error: answer(401), refused: true },
    { said: 'a token that ended', error: answer(403, { tokenInvalid: true }), refused: true },
    { said: 'a server at fault', error: answer(503), refused: false },
    { said: 'no answer', error: new TypeError('Network request failed'), refused: false },
  ])('is a refusal or not: $said', ({ error, refused }) => {
    expect(isRefusal(error)).toBe(refused);
  });
});

describe('a refusal', () => {
  it.each([
    { said: 'the PIN is required', body: { pinRequired: true }, sent: undefined, asks: true },
    { said: 'the PIN sent is wrong', body: {}, sent: '1234', asks: true },
    { said: 'the token ended', body: { tokenInvalid: true }, sent: '1234', asks: false },
    { said: 'nothing, no PIN sent', body: {}, sent: undefined, asks: false },
  ])('asks for the PIN or not: $said', ({ body, sent, asks }) => {
    expect(asksForPin(answer(401, body), sent)).toBe(asks);
  });
});
