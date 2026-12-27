import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { reasonText } from '#admin/features/sign-in/sign-in-reasons';

const t = createTranslator('en');

describe('reasonText', () => {
  it.each([
    [
      'the words the page has for a failure',
      'token.audience',
      'The ID token was issued for another client ID.',
    ],
    [
      'the code of a failure it has no words for',
      'exchange.server_error',
      'The sign-in failed (exchange.server_error).',
    ],
  ])('says %s', (_name, reason, said) => {
    expect(reasonText(reason, t)).toBe(said);
  });
});
