import { describe, expect, it } from 'vitest';
import { joined, secondsOf, shared, without } from '#status/lib/spans';

const span = (from: number, to: number) => ({ from, to });

describe('joined', () => {
  it('puts spans in order and makes one of those that touch or overlap', () => {
    const whole = joined([span(50, 60), span(0, 10), span(10, 20), span(15, 30)]);

    expect(whole).toEqual([span(0, 30), span(50, 60)]);
  });

  it('joins a span to the one before it, not to the first', () => {
    expect(joined([span(0, 5), span(20, 30), span(30, 40)])).toEqual([span(0, 5), span(20, 40)]);
  });

  it('keeps the longer end when a span lies inside another', () => {
    expect(joined([span(0, 100), span(20, 30)])).toEqual([span(0, 100)]);
  });

  it('drops a span with no time in it', () => {
    expect(joined([span(5, 5), span(9, 7)])).toEqual([]);
  });

  it('leaves the spans it was given as they were', () => {
    const given = [span(0, 10), span(10, 20)];

    joined(given);

    expect(given).toEqual([span(0, 10), span(10, 20)]);
  });
});

describe('shared', () => {
  it('keeps the time that is in both', () => {
    const both = shared([span(0, 10), span(20, 30)], [span(5, 25)]);

    expect(both).toEqual([span(5, 10), span(20, 25)]);
  });

  it('finds nothing in two spans that only touch', () => {
    expect(shared([span(0, 10)], [span(10, 20)])).toEqual([]);
  });
});

describe('without', () => {
  it('cuts a hole in the middle of a span', () => {
    expect(without([span(0, 100)], [span(40, 60)])).toEqual([span(0, 40), span(60, 100)]);
  });

  it('cuts off an end, or all of a span', () => {
    const left = without([span(0, 10), span(20, 30), span(40, 50)], [span(5, 35)]);

    expect(left).toEqual([span(0, 5), span(40, 50)]);
  });

  it('leaves no empty span where a cut starts or ends with one', () => {
    expect(without([span(0, 10)], [span(0, 4)])).toEqual([span(4, 10)]);
    expect(without([span(0, 10)], [span(6, 10)])).toEqual([span(0, 6)]);
  });

  it('leaves a span nothing is taken from', () => {
    expect(without([span(0, 10)], [])).toEqual([span(0, 10)]);
  });
});

describe('secondsOf', () => {
  it('adds the length of every span', () => {
    expect(secondsOf([span(0, 10), span(20, 25)])).toBe(15);
    expect(secondsOf([])).toBe(0);
  });
});
