import { describe, expect, it } from 'vitest';
import { outages } from '#status/lib/outages';
import { downSince, NOON, pictureWith, serviceSeen } from '#status/test-support';

const span = (from: number, to: number) => ({ from: NOON - from, to: NOON - to });

describe('outages', () => {
  it('lists them with the latest first', () => {
    const picture = pictureWith(serviceSeen({ downs: [span(9000, 8000), span(500, 400)] }));

    const starts = outages(picture).map(({ from }) => from);

    expect(starts).toEqual([NOON - 500, NOON - 9000]);
  });

  it('makes one of services that went down within three minutes, until the last is back', () => {
    const picture = pictureWith(
      serviceSeen({ id: 'push', downs: [span(5820, 5000)] }),
      serviceSeen({ id: 'mail', downs: [span(6000, 4000)] }),
      serviceSeen({ id: 'site', downs: [span(5819, 3000)] }),
    );

    expect(outages(picture)).toEqual([
      { services: ['site'], from: NOON - 5819, to: NOON - 3000 },
      { services: ['mail', 'push'], from: NOON - 6000, to: NOON - 4000 },
    ]);
  });

  it('holds each one against the one before it, not against the first', () => {
    const picture = pictureWith(
      serviceSeen({ id: 'push', downs: [span(9000, 8900), span(5000, 4900)] }),
      serviceSeen({ id: 'mail', downs: [span(4950, 4800)] }),
    );

    expect(outages(picture)).toEqual([
      { services: ['push', 'mail'], from: NOON - 5000, to: NOON - 4800 },
      { services: ['push'], from: NOON - 9000, to: NOON - 8900 },
    ]);
  });

  it('names a service once that went down twice in the same moment', () => {
    const picture = pictureWith(serviceSeen({ downs: [span(1000, 960), span(900, 800)] }));

    expect(outages(picture)).toEqual([{ services: ['relay'], from: NOON - 1000, to: NOON - 800 }]);
  });

  it('leaves open the last outage of a service that is still down, and only that one', () => {
    const relay = { ...downSince('relay', NOON - 300), downs: [span(9000, 8000), span(300, 0)] };

    const ends = outages(pictureWith(relay)).map(({ to }) => to);

    expect(ends).toEqual([null, NOON - 8000]);
  });

  it('stays open while one of its services is still down', () => {
    const back = serviceSeen({ id: 'mail', downs: [span(600, 300)] });

    const [first] = outages(pictureWith(back, downSince('push', NOON - 550)));
    const [second] = outages(pictureWith(downSince('push', NOON - 620), back));

    expect(first).toMatchObject({ services: ['mail', 'push'], to: null });
    expect(second).toMatchObject({ services: ['push', 'mail'], to: null });
  });
});
