import { describe, expect, it } from 'vitest';
import { invitationAt, invitationLink, readInvitation } from './invitation';

const HOME = { serverUrl: 'https://home.test', token: 'i-1_A' };

describe('readInvitation', () => {
  it.each([
    ['the link alone', 'https://home.test/join?invite=i-1_A'],
    ['a link with spaces around it', '  https://home.test/join?invite=i-1_A\n'],
    ['the message it came in', 'Join us: https://home.test/join?invite=i-1_A. See you!'],
    ['a link with more after the token', 'https://home.test/join?invite=i-1_A&utm=mail'],
    ['the link the app makes itself', invitationLink('https://home.test', 'i-1_A')],
    ['the link that opens the app', 'https://open.kroma.tv/#home.test/join?invite=i-1_A'],
    ['the second link of a message', 'https://home.test https://home.test/join?invite=i-1_A'],
  ])('reads %s', (_, pasted) => {
    expect(readInvitation(pasted)).toEqual(HOME);
  });

  it('keeps the port and the scheme of a server at home', () => {
    const read = readInvitation('http://192.168.1.50:4040/join?invite=i1');

    expect(read?.serverUrl).toBe('http://192.168.1.50:4040');
  });

  it('keeps them behind a link that opens the app', () => {
    const read = readInvitation('https://open.kroma.tv/#http://192.168.1.50:4040/join?invite=i1');

    expect(read?.serverUrl).toBe('http://192.168.1.50:4040');
  });

  it.each([
    ['nothing', ''],
    ['the address of a server', 'https://home.test'],
    ['a link without a token', 'https://home.test/join?invite='],
    ['another page of a server', 'https://home.test/reset?token=i1'],
    ['a scheme of its own', 'kroma://join?invite=i1'],
    ['a host behind a name', 'https://home.test@other.test/join?invite=i1'],
    ['a link inside another', 'https://home.test/?to=https://other.test/join?invite=i1'],
  ])('finds none in %s', (_, pasted) => {
    expect(readInvitation(pasted)).toBeNull();
  });
});

describe('invitationAt', () => {
  it('is the server of the page itself, whatever its query names', () => {
    const page = new URL('https://home.test/join?invite=i1&to=https://other.test/join?invite=i2');

    expect(invitationAt(page)).toEqual({ serverUrl: 'https://home.test', token: 'i1' });
  });

  it.each(['https://home.test/', 'https://home.test/join', 'https://home.test/a/join?invite=i1'])(
    'is none on %s',
    (address) => {
      expect(invitationAt(new URL(address))).toBeNull();
    },
  );
});
