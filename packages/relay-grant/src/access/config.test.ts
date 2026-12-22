import { describe, expect, it } from 'vitest';
import { configFrom } from './config';
import { AUD, OWNER, SETTINGS, TEAM } from './test-support';

describe('configFrom', () => {
  it('reads the three settings, with the emails in lower case', () => {
    expect(configFrom({ ...SETTINGS, ADMIN_EMAILS: ' Owner@Kroma.tv , b@c.d ' })).toEqual({
      teamDomain: TEAM,
      aud: AUD,
      emails: [OWNER, 'b@c.d'],
    });
  });

  it.each(['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'ADMIN_EMAILS'])(
    'is not configured without %s',
    (setting) => {
      expect(configFrom({ ...SETTINGS, [setting]: undefined })).toBeNull();
      expect(configFrom({ ...SETTINGS, [setting]: '  ' })).toBeNull();
    },
  );

  it('treats an empty list of administrators as nobody, never as everybody', () => {
    expect(configFrom({ ...SETTINGS, ADMIN_EMAILS: ' , ' })).toBeNull();
  });
});
