import { describe, expect, it } from 'vitest';
import { remembered } from '../accounts-stage.fixture';
import { entryMode, givenName, pathToReturnTo } from './gate-mode';

const PICK = { kind: 'pick' };
const ASK_WHO = { kind: 'login', user: null };

describe('entryMode', () => {
  it.each([
    { listed: true, kept: [], mode: PICK },
    { listed: false, kept: [remembered('ana')], mode: PICK },
    { listed: false, kept: [], mode: ASK_WHO },
  ])(
    'opens on $mode.kind with accounts listed: $listed, remembered: $kept.length',
    ({ listed, kept, mode }) => {
      expect(entryMode({ publicUserList: listed }, kept)).toEqual(mode);
    },
  );
});

describe('givenName', () => {
  it.each([
    { serverName: 'Home', name: 'Home' },
    { serverName: 'KROMA', name: null },
    { serverName: '', name: null },
    { serverName: undefined, name: null },
  ])('reads $name from $serverName', ({ serverName, name }) => {
    expect(givenName({ serverName })).toBe(name);
  });
});

describe('pathToReturnTo', () => {
  it.each([
    { pathname: '/admin/remote', search: '', hash: '#plus=KEY', back: '/admin/remote#plus=KEY' },
    { pathname: '/login', search: '?redirect=/shows%23cast', hash: '', back: '/shows#cast' },
    { pathname: '/movies', search: '?sort=recent', hash: '', back: '/movies?sort=recent' },
    { pathname: '/movies', search: '?redirect=/shows', hash: '', back: '/movies?redirect=/shows' },
    { pathname: '/login', search: '?redirect=/shows', hash: '', back: '/shows' },
    { pathname: '/login', search: '?redirect=https://evil.test', hash: '', back: '/' },
    { pathname: '/login', search: '', hash: '', back: '/' },
    { pathname: '/sso', search: '?flow=f1', hash: '', back: '/' },
  ])('comes back to $back from $pathname$search$hash', ({ pathname, search, hash, back }) => {
    expect(pathToReturnTo({ pathname, search, hash })).toBe(back);
  });
});
