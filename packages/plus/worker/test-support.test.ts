import { describe, expect, it } from 'vitest';
import { database } from './test-support';

function matches(text: string, pattern: string) {
  return database().prepare('SELECT ?1 LIKE ?2 AS matched').bind(text, pattern).all();
}

describe('the test database', () => {
  it('matches a pattern of fifty bytes', async () => {
    const pattern = `%${'a'.repeat(49)}`;

    const { results } = await matches(`b${'a'.repeat(49)}`, pattern);

    expect(results).toEqual([{ matched: 1 }]);
  });

  it('answers no for a text the pattern does not match', async () => {
    const { results } = await matches('films', 'series%');

    expect(results).toEqual([{ matched: 0 }]);
  });

  it('refuses a pattern of more than fifty bytes, as D1 does', async () => {
    const pattern = `%${'é'.repeat(25)}`;

    const answer = matches('films', pattern);

    await expect(answer).rejects.toThrow('LIKE or GLOB pattern too complex');
  });
});
