import { describe, expect, it } from 'vitest';
import { oauthAppOf } from './oauth-app';

describe('oauthAppOf', () => {
  it('names the app after the host, and has GitHub come back to it', () => {
    expect(oauthAppOf('https://lingua.test:8443')).toEqual({
      name: 'Lingua lingua.test:8443',
      homepage: 'https://lingua.test:8443',
      callback: 'https://lingua.test:8443/auth/callback',
    });
  });

  it('cuts a long name at the 34 characters GitHub takes', () => {
    const { name } = oauthAppOf('https://a-very-long-host-name.translate.example');

    expect(name).toBe('Lingua a-very-long-host-name.trans');
    expect(name).toHaveLength(34);
  });
});
