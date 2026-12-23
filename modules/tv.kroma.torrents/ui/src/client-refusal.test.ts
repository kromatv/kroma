import { KromaApiError } from '@kromatv/client';
import { apiErrorText } from '@kromatv/module-sdk';
import { describe, expect, it } from 'vitest';
import { inWords } from './client-refusal';

const say = (key: string) => `said ${key}`;

describe('why the server refused a download client', () => {
  it('is a sentence when only one folder of the mapping was filled in', () => {
    const refused = new KromaApiError(400, 'refused', { error: 'dlclients.halfMapped' });

    const shown = inWords(refused, say);

    expect(apiErrorText(shown, 'fallback')).toBe('said dlclients.halfMapped');
  });

  it.each([
    new KromaApiError(500, 'refused', { error: 'cannot reach the client' }),
    new KromaApiError(500, 'refused'),
    new Error('offline'),
  ])('is left as it came for anything else: %s', (cause) => {
    expect(inWords(cause, say)).toBe(cause);
  });
});
