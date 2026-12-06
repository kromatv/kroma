import { describe, expect, it } from 'vitest';

const { Route } = await import('./_app.connect');

function searchOf(raw: Record<string, unknown>) {
  const validate = Route.options.validateSearch;
  if (typeof validate !== 'function') {
    throw new TypeError('the connect route reads its search');
  }
  return validate(raw);
}

describe('the code in a connect link', () => {
  it('keeps a code the router read as a number', () => {
    expect(searchOf({ code: 1234 })).toEqual({ code: '1234' });
  });

  it('keeps a code with a leading zero', () => {
    expect(searchOf({ code: '0042' })).toEqual({ code: '0042' });
  });

  it('drops a code that is neither text nor a whole number', () => {
    expect(searchOf({ code: { a: 1 } })).toEqual({ code: undefined });
  });
});
