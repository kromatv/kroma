import type { Incident } from '@kromatv/status-watch/feed';
import { SERVICES, type ServiceId } from '@kromatv/status-watch/services';
import { describe, expect, it } from 'vitest';
import { overall, type Picture, pictureOf, type State } from '#status/lib/picture';
import { NOON, pictureWith, servedFeed, serviceSeen } from '#status/test-support';

const incident = (service: ServiceId, from: number, to: number | null): Incident => ({
  service,
  from,
  to,
  why: 'silent',
});

function seen(picture: Picture, id: ServiceId) {
  const service = picture.services.find((each) => each.id === id);
  if (!service) {
    throw new Error(`no ${id}`);
  }
  return service;
}

const relayAfter = (secs: number) =>
  seen(pictureOf([servedFeed({ checkedAt: NOON - secs })], NOON), 'relay').state;

describe('pictureOf', () => {
  it('shows every service well when both watchers just found it so', () => {
    const picture = pictureOf([servedFeed(), servedFeed({ watcher: 'host' })], NOON);

    expect(picture.services.map(({ state }) => state)).toEqual(SERVICES.map(() => 'well'));
    expect(picture.checkedAt).toBe(NOON - 20);
  });

  it('knows nothing when neither watcher answers', () => {
    const picture = pictureOf([], NOON);

    expect(picture.checkedAt).toBeNull();
    expect(seen(picture, 'site')).toMatchObject({ state: 'unknown', watched: [], downs: [] });
  });

  it('believes the watcher on other ground than the service, whatever the other one says', () => {
    const edge = servedFeed({ incidents: [incident('site', NOON - 600, null)] });
    const host = servedFeed({ watcher: 'host', incidents: [incident('relay', NOON - 600, null)] });

    const picture = pictureOf([edge, host], NOON);

    expect(seen(picture, 'site')).toMatchObject({ state: 'well', downs: [] });
    expect(seen(picture, 'relay')).toMatchObject({ state: 'well', downs: [] });
  });

  it('takes the other watcher where the first one stopped looking', () => {
    const host = servedFeed({ watcher: 'host', checkedAt: NOON - 1800 });
    const edge = servedFeed({
      incidents: [incident('site', NOON - 2400, NOON - 2000), incident('site', NOON - 900, null)],
    });

    const site = seen(pictureOf([edge, host], NOON), 'site');

    expect(site.state).toBe('down');
    expect(site.downs).toEqual([{ from: NOON - 900, to: NOON - 20 }]);
    expect(site.watched).toEqual([{ from: NOON - 3600, to: NOON - 20 }]);
  });

  it('stops believing a feed five minutes after its last look', () => {
    expect(relayAfter(299)).toBe('well');
    expect(relayAfter(300)).toBe('unknown');
  });

  it('counts an outage that is over as time down, and the service as well', () => {
    const edge = servedFeed({ incidents: [incident('relay', NOON - 900, NOON - 600)] });

    const relay = seen(pictureOf([edge], NOON), 'relay');

    expect(relay).toMatchObject({ state: 'well', downs: [{ from: NOON - 900, to: NOON - 600 }] });
  });

  it('leaves out the time the watcher itself was away', () => {
    const edge = servedFeed({
      pauses: [{ from: NOON - 1200, to: NOON - 600 }],
      incidents: [incident('relay', NOON - 1500, NOON - 300)],
    });

    const relay = seen(pictureOf([edge], NOON), 'relay');

    expect(relay.watched).toEqual([
      { from: NOON - 3600, to: NOON - 1200 },
      { from: NOON - 600, to: NOON - 20 },
    ]);
    expect(relay.downs).toEqual([
      { from: NOON - 1500, to: NOON - 1200 },
      { from: NOON - 600, to: NOON - 300 },
    ]);
  });

  it('knows nothing of a service the watcher never heard of', () => {
    const picture = pictureOf([servedFeed({ services: { site: NOON - 3600 } })], NOON);

    expect(seen(picture, 'relay').state).toBe('unknown');
  });
});

describe('overall', () => {
  it.each<[string, State[]]>([
    ['well', ['well', 'well']],
    ['some', ['well', 'down']],
    ['some', ['unknown', 'down']],
    ['all', ['down', 'down']],
    ['unknown', ['well', 'unknown']],
  ])('says %s of services that are %j', (answer, states) => {
    const picture = pictureWith(...states.map((state) => serviceSeen({ state })));

    expect(overall(picture)).toBe(answer);
  });
});
