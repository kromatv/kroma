import { describe, expect, it } from 'vitest';
import { AllReady, AppClaims, Catalog, Healthy, Release, Sources } from './answers';
import { SERVICES } from './services';

describe('the services watched', () => {
  it('has each of them once', () => {
    const ids = SERVICES.map(({ id }) => id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('asks them over an encrypted connection only', () => {
    const urls = SERVICES.flatMap(({ probe }) => ('url' in probe ? [probe.url] : []));

    expect(urls.filter((url) => !url.startsWith('https://'))).toEqual([]);
  });

  it('believes about each of them the watcher that stands elsewhere', () => {
    const elsewhere = SERVICES.filter(({ outside }) => outside === 'edge').map(({ id }) => id);

    expect(elsewhere).toEqual(['downloads', 'tv', 'relay']);
  });
});

describe('the right answers', () => {
  it.each([
    ['a service that is well', Healthy, { ok: true }],
    ['a push relay with both of its ways out', AllReady, { ok: true, apns: true, fcm: true }],
    ['a catalog of modules', Catalog, { modules: [{ id: 'tv.kroma.torrents' }] }],
    ['a package source', Sources, { packages: [{ link: 'https://github.com/kroma.spk' }] }],
    [
      'the app that opens the links of a site',
      AppClaims,
      { applinks: { details: [{ appIDs: ['TEAM.tv.kroma.app'] }] } },
    ],
    ['a release', Release, { version: '0.1.39', platforms: {} }],
  ])('takes %s', (_, shape, answer) => {
    expect(shape.safeParse(answer).success).toBe(true);
  });

  it.each([
    ['a service that is not well', Healthy, { ok: false }],
    ['a push relay with one way out closed', AllReady, { ok: true, apns: false, fcm: true }],
    ['a health report that does not say so', AllReady, { apns: true }],
    ['a catalog with nothing in it', Catalog, { modules: [] }],
    ['a package source with nothing in it', Sources, { packages: [] }],
    ['links that no app opens', AppClaims, { applinks: { details: [] } }],
    ['a release without a version', Release, { version: '' }],
  ])('refuses %s', (_, shape, answer) => {
    expect(shape.safeParse(answer).success).toBe(false);
  });
});
