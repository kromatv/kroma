import { describe, expect, it } from 'vitest';
import { invitationLink } from '#admin/features/users/invitation-link';

const HERE = 'http://localhost';
const SERVER_LINK = 'https://kroma.test/join/made-by-the-server';

describe('the address of an invitation', () => {
  it('opens the page the server made for it in the app', () => {
    const link = invitationLink({ url: SERVER_LINK, token: 't1' }, HERE);

    expect(link).toBe('https://open.kroma.tv/#kroma.test/join/made-by-the-server');
  });

  it('opens the join page of this address in the app when the server made none', () => {
    const link = invitationLink({ url: null, token: 't1' }, HERE);

    expect(link).toBe('https://open.kroma.tv/#http://localhost/join?invite=t1');
  });
});
