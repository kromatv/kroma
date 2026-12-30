import { describe, expect, it } from 'vitest';
import { createHandScroll } from './hand-scroll';

const page = { viewport: 400, content: 2000 };

function moved(offsets: readonly number[], hand = createHandScroll('y')) {
  offsets.forEach((offset) => hand.move({ offset, ...page }));
  return hand;
}

describe('createHandScroll', () => {
  it('knows no hand before the page has moved', () => {
    expect(createHandScroll('y').taken()).toBe(false);
  });

  it('forgives the pixel a scaled screen rounds away, and no more', () => {
    expect(moved([1]).taken()).toBe(false);
    expect(moved([2]).taken()).toBe(true);
  });

  it('takes a scroll away from where the focus sent it for a hand', () => {
    expect(moved([120]).taken()).toBe(true);
  });

  it('takes a scroll on its way there for the focus, however it is cut short', () => {
    const hand = createHandScroll('y');

    hand.send(900);
    moved([200, 500], hand);
    hand.send(300);
    moved([420, 300], hand);

    expect(hand.taken()).toBe(false);
  });

  it('sees a hand that turns back before the page is there', () => {
    const hand = createHandScroll('y');

    hand.send(900);
    moved([200, 500, 380], hand);

    expect(hand.taken()).toBe(true);
  });

  it('forgets the hand once the focus moves the page again', () => {
    const hand = moved([120]);

    hand.send(600);

    expect(hand.taken()).toBe(false);
  });

  it.each([
    ['knows a page pulled back by a content that got shorter', 300, false],
    ['knows it a rounded pixel before the end', 299, false],
    ['takes a scroll that stops before the end for a hand', 298, true],
  ])('%s', (_, offset, taken) => {
    const hand = createHandScroll('y');
    hand.send(1600);
    moved([1600], hand);

    hand.move({ offset, viewport: 400, content: 700 });

    expect(hand.taken()).toBe(taken);
  });
});
