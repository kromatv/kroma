import { describe, expect, it } from 'vitest';
import { resolveBuildInfo } from './build-info';

const UNSTAMPED = {
  version: '0.1.35',
  commit: null,
  commitFull: null,
  branch: null,
  dirty: false,
  buildDate: null,
  repository: null,
};

describe('resolveBuildInfo', () => {
  it.each([undefined, null, {}])('knows the version alone from %j', (stamped) => {
    expect(resolveBuildInfo(stamped, '0.1.35')).toEqual(UNSTAMPED);
  });

  it('takes what the bundler stamped over the version it is given', () => {
    const stamped = { version: '0.1.36', commit: 'a1b2c3d', dirty: true };

    expect(resolveBuildInfo(stamped, '0.1.35')).toEqual({ ...UNSTAMPED, ...stamped });
  });

  it('gives a record nothing can change', () => {
    expect(Object.isFrozen(resolveBuildInfo({}, '0.1.35'))).toBe(true);
  });
});
