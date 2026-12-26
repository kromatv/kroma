import { createElement } from 'react';
import { expect, it } from 'vitest';
import { nameOf } from './name-of';

it('reads past an empty text to the first one that says something', () => {
  expect(nameOf(['', 4, createElement('b', null, 'Drama'), 'Crime'])).toBe('Drama');
});
