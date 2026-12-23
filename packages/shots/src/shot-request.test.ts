import { describe, expect, it } from 'vitest';
import { shotRequest } from './shot-request';

const targetsOf = (...argv: string[]) => shotRequest(argv).targets.map(({ id }) => id);

describe('shotRequest', () => {
  it('photographs home on every browser target when only named', () => {
    const { targets, ...request } = shotRequest(['about']);

    expect(targets.map(({ id }) => id)).toEqual(['web', 'tizen', 'webos']);
    expect(request).toEqual({
      slug: 'about',
      screen: { path: '/', route: 'home', params: undefined, keys: [], settleMs: 600 },
      seed: undefined,
      port: undefined,
      metroPort: 8081,
      repo: 'kromatv/kroma',
      upload: false,
    });
  });

  it('takes every option it is given', () => {
    const request = shotRequest([
      'films',
      '--route',
      'grid',
      '--params',
      '{"kind":"films"}',
      '--path',
      '/films',
      '--keys',
      'ArrowDown, Enter,',
      '--settle',
      '50',
      '--seed',
      'me.json',
      '--port',
      '4000',
      '--metro-port',
      '9000',
      '--repo',
      'me/fork',
      '--targets',
      'tizen,appletv',
      '--publish',
    ]);

    expect(request).toMatchObject({
      screen: {
        path: '/films',
        route: 'grid',
        params: { kind: 'films' },
        keys: ['ArrowDown', 'Enter'],
        settleMs: 50,
      },
      seed: 'me.json',
      port: 4000,
      metroPort: 9000,
      repo: 'me/fork',
      upload: true,
    });
  });

  it('keeps the default ports where a port flag carries no number', () => {
    const request = shotRequest(['about', '--port', '--metro-port', '--publish']);

    expect(request).toMatchObject({ port: undefined, metroPort: 8081, upload: true });
  });

  it.each([[[]], [['--route', 'home']]])('prints the usage when no slug leads %j', (argv) => {
    expect(() => shotRequest(argv)).toThrow(/^usage: bun run shots:pr <slug>/);
  });

  it('refuses a word that belongs to no flag, usage included', () => {
    expect(() => shotRequest(['about', 'web'])).toThrow(/unexpected argument "web"\n\nusage:/);
  });

  it('refuses one port for two browser targets, and takes it for one', () => {
    expect(() => shotRequest(['about', '--port', '4000'])).toThrow(/one dom target at a time/);
    expect(targetsOf('about', '--port', '4000', '--targets', 'web,appletv')).toEqual([
      'web',
      'appletv',
    ]);
  });
});
