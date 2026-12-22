import { describe, expect, it } from 'vitest';
import { Problem } from './problem';
import { problemNotice } from './problem-notice';

describe('problemNotice', () => {
  it('puts the way that solves each problem first, and always leads home', () => {
    const ways = Problem.options.map((problem) => [problem, problemNotice(problem).ways]);

    expect(Object.fromEntries(ways)).toEqual({
      'sign-in-unavailable': ['setup', 'home'],
      'sign-in-expired': ['sign-in', 'home'],
      'sign-in-refused': ['sign-in', 'home'],
    });
  });

  it('only leads home from a problem nobody named', () => {
    expect(problemNotice(undefined)).toMatchObject({
      title: 'Something went wrong',
      ways: ['home'],
    });
  });
});
