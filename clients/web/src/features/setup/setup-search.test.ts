import { expect, it } from 'vitest';
import { readSetupSearch } from './setup-search';

it('reads a bare address as the first step of a fresh server', () => {
  expect(readSetupSearch({})).toEqual({ step: 'language', start: 'fresh', reached: 'language' });
});

it('keeps a step reached past the one on screen', () => {
  expect(readSetupSearch({ step: 'owner', start: 'bring', reached: 'people' })).toEqual({
    step: 'owner',
    start: 'bring',
    reached: 'people',
  });
});

it('counts the step on screen as reached', () => {
  expect(readSetupSearch({ step: 'people', reached: 'owner' }).reached).toBe('people');
});

it('forgets a step and a start that do not exist', () => {
  expect(readSetupSearch({ step: 'nowhere', start: 'never', reached: 7 })).toEqual({
    step: 'language',
    start: 'fresh',
    reached: 'language',
  });
});
