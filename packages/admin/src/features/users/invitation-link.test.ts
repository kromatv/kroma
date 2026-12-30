import { appLink } from '@kromatv/site-meta';
import { describe, expect, it } from 'vitest';
import { invitationLink } from '#admin/features/users/invitation-link';

const HERE = 'http://localhost';
const SERVER_LINK = 'https://kroma.test/join/made-by-the-server';

describe('the address of an invitation', () => {
  it('opens the page the server made for it in the app', () => {
    const link = invitationLink({ url: SERVER_LINK, token: 't1' }, HERE);

    expect(link).toBe(appLink(SERVER_LINK));
  });

  it('opens the join page of this address in the app when the server made none', () => {
    const link = invitationLink({ url: null, token: 't1' }, 'https://films.test');

    expect(link).toBe(appLink('https://films.test/join?invite=t1'));
  });

  it('stays the join page of this address on a home network, which may have no internet', () => {
    const link = invitationLink({ url: null, token: 't1' }, 'http://192.168.1.5:4040');

    expect(link).toBe('http://192.168.1.5:4040/join?invite=t1');
  });

  it('stays the page the server made when that one is on a home network', () => {
    const page = 'http://nas.lan/join?invite=t1';

    expect(invitationLink({ url: page, token: 't1' }, HERE)).toBe(page);
  });
});
