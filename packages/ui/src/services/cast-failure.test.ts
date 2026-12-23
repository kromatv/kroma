import { KromaApiError } from '@kromatv/client';
import { describe, expect, it } from 'vitest';
import { castFailureOf } from './cast-failure';

describe('castFailureOf', () => {
  it.each([
    ['a television that went away', new KromaApiError(404, 'gone'), 'cast.gone'],
    [
      'a title that went away',
      new KromaApiError(404, 'gone', { code: 'error.itemNotFound' }),
      'cast.titleGone',
    ],
    [
      'a server that failed, whatever it says of the title',
      new KromaApiError(500, 'boom', { code: 'error.itemNotFound' }),
      'cast.failed',
    ],
    ['a request that never got there', new Error('offline'), 'cast.failed'],
  ])('tells %s apart', (_, error, failure) => {
    expect(castFailureOf(error)).toBe(failure);
  });
});
