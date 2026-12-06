import { describe, expect, it } from 'vitest';
import { buildNumber, type Context, resolveVersion } from './version';

const NOW = new Date('2026-08-23T10:00:00Z');

const context = (over: Partial<Context>): Context => ({
  event: 'push',
  refType: 'branch',
  refName: 'main',
  input: undefined,
  targets: undefined,
  heading: '0.1.39',
  now: NOW,
  ...over,
});

describe('resolveVersion', () => {
  it('builds a push to main as a candidate of the version it is heading for', () => {
    const resolved = resolveVersion(context({ heading: '0.1.40' }));

    expect(resolved).toMatchObject({ version: '0.1.40', triplet: '0.1.40', channel: 'candidate' });
    expect(resolved.canary).toBe(`0.1.40-canary.${buildNumber(NOW)}`);
  });

  it('releases a tag push as stable, stamped with the tag', () => {
    const resolved = resolveVersion(context({ refType: 'tag', refName: 'v0.2.0-rc1' }));

    expect(resolved).toMatchObject({ version: '0.2.0-rc1', triplet: '0.2.0', channel: 'stable' });
  });

  it('refuses a tag that is not the product shape', () => {
    expect(() => resolveVersion(context({ refType: 'tag', refName: 'canary' }))).toThrow(
      /not vX\.Y\.Z/,
    );
  });

  it('releases a dispatch of the npm packages at a tag as stable, stamped with the tag', () => {
    const resolved = resolveVersion(
      context({
        event: 'workflow_dispatch',
        refType: 'tag',
        refName: 'v0.1.39',
        targets: 'packages',
      }),
    );

    expect(resolved).toMatchObject({ version: '0.1.39', channel: 'stable' });
  });

  it('builds a dispatch of the npm packages on a branch and publishes nothing', () => {
    const resolved = resolveVersion(context({ event: 'workflow_dispatch', targets: 'packages' }));

    expect(resolved).toMatchObject({ version: '0.1.39', channel: 'none' });
  });

  it('builds any other dispatch at a tag and publishes nothing', () => {
    const resolved = resolveVersion(
      context({ event: 'workflow_dispatch', refType: 'tag', refName: 'v0.1.39', targets: 'all' }),
    );

    expect(resolved).toMatchObject({ channel: 'none' });
  });

  it('builds a dispatch on whatever it was asked for and publishes nothing', () => {
    expect(resolveVersion(context({ event: 'workflow_dispatch', input: '9.9.9' }))).toMatchObject({
      version: '9.9.9',
      channel: 'none',
    });
    expect(resolveVersion(context({ event: 'workflow_dispatch', input: '' }))).toMatchObject({
      version: '0.1.39',
      channel: 'none',
    });
  });

  it('refuses a dispatch input that is not a version', () => {
    expect(() =>
      resolveVersion(context({ event: 'workflow_dispatch', input: '0.1.0$(id)' })),
    ).toThrow(/not X\.Y\.Z/);
  });

  it('refuses a tag that carries more than a version', () => {
    expect(() =>
      resolveVersion(
        context({
          event: 'workflow_dispatch',
          refType: 'tag',
          refName: 'v1.0.0;x',
          targets: 'packages',
        }),
      ),
    ).toThrow(/not X\.Y\.Z/);
  });

  it('refuses a heading that carries build metadata', () => {
    expect(() => resolveVersion(context({ heading: '0.1.40+local' }))).toThrow(/not X\.Y\.Z/);
  });
});

describe('buildNumber', () => {
  it('counts minutes since 2020 and only ever goes up', () => {
    expect(buildNumber(new Date('2020-01-01T00:01:00Z'))).toBe(1);
    expect(buildNumber(new Date('2026-08-23T10:01:00Z'))).toBe(buildNumber(NOW) + 1);
  });
});
