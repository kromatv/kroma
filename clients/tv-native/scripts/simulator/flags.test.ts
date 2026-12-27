import { describe, expect, it } from 'vitest';
import { simulatorFlags } from './flags';

describe('simulatorFlags', () => {
  it('signs in to the public demo unless a server is named', () => {
    const flags = simulatorFlags(['webos', '--no-logs']);

    expect(flags).toEqual({
      platform: 'webos',
      signIn: {
        server: 'https://demo.kroma.tv',
        account: 'KROMA Demo',
        password: 'KROMA Demo',
      },
      instance: [],
      run: ['--no-logs'],
    });
  });

  it('signs in to a named server, and hands the simulator the rest', () => {
    const flags = simulatorFlags(
      ['tizen', '--server', 'http://a:4040', '--account', 'me', '--instance', 'b', '--no-logs'],
      'secret',
    );

    expect(flags.signIn).toEqual({ server: 'http://a:4040', account: 'me', password: 'secret' });
    expect(flags.instance).toEqual(['--instance', 'b']);
    expect(flags.run).toEqual(['--instance', 'b', '--no-logs']);
  });

  it('leaves the TV as it is with --keep-session', () => {
    const flags = simulatorFlags(['tizen', '--keep-session']);

    expect(flags.signIn).toBeNull();
    expect(flags.run).toEqual([]);
  });

  it('refuses an unknown TV, and a server with nobody to sign in', () => {
    expect(() => simulatorFlags(['tvos'])).toThrow('usage:');
    expect(() => simulatorFlags(['tizen', '--server', 'http://a'])).toThrow('--server needs');
  });
});
