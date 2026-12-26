// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { REVEAL, reveal } from './image-reveal';

it('fades a picture in as its bytes land, unless it is shown already', () => {
  const states = ['wait', 'shown'].map((state) => {
    const img = document.createElement('img');
    img.setAttribute(REVEAL, state);
    reveal(img);
    return img.getAttribute(REVEAL);
  });

  expect(states).toEqual(['in', 'shown']);
});
