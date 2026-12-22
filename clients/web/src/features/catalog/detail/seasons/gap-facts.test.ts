import type { Translate } from '@kromatv/i18n';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gapFacts } from './gap-facts';

const t: Translate = (key: string, vars?: Record<string, unknown>) =>
  vars ? `${key}:${Object.values(vars).join(',')}` : key;

const facts = (listed: Parameters<typeof gapFacts>[1]) => gapFacts({ t, locale: 'en' }, listed);

const LISTED = { episode: 9, title: 'The Wedding', airDate: '2031-03-14' };

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2031, 2, 11) });
});

afterEach(() => {
  vi.useRealTimers();
});

it('says when an episode airs, from today and by its date', () => {
  expect(facts(LISTED)).toBe('In 3 days · Mar 14, 2031');
});

it('ends with how long the episode runs, when the provider says', () => {
  expect(facts({ ...LISTED, overview: null, stillUrl: null, runtimeMin: 48 })).toBe(
    'In 3 days · Mar 14, 2031 · format.runtimeMinutes:48',
  );
  expect(facts({ ...LISTED, overview: null, stillUrl: null, runtimeMin: null })).toBe(
    'In 3 days · Mar 14, 2031',
  );
});

it('says the date is not known for an episode listed without one', () => {
  expect(facts({ ...LISTED, airDate: null })).toBe('requests.noDate');
});

it('says nothing of an episode the provider does not list', () => {
  expect(facts(null)).toBe('');
});
