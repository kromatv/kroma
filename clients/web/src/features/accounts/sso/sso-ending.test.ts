import type { AuthConfig } from '@kromatv/client/accounts';
import { FlowId, type FlowResult } from '@kromatv/client/sso';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { claimMethods, endingOf, ssoWords } from './sso-ending';

const KEYS = { flowId: FlowId.parse('f1'), secret: 's', code: 'c' };

const en = createTranslator('en');

const CONFIG: AuthConfig = {
  publicUserList: true,
  hasAccounts: true,
  serverName: 'Home',
  signIn: {
    methods: [
      { id: 'p0', kind: 'oidc', label: 'Keycloak' },
      { id: 'p1', kind: 'oidc', label: '' },
      { id: 'passkey', kind: 'passkey' },
    ],
  },
};

const PASSWORD = { id: 'password', kind: 'password' };
const PASSKEY = { id: 'passkey', kind: 'passkey' };

describe('endingOf', () => {
  it.each<{ result: FlowResult; ending: object }>([
    { result: { status: 'requested' }, ending: { message: 'requested', keys: KEYS } },
    { result: { status: 'emailTaken' }, ending: { message: 'emailTaken', keys: KEYS } },
    { result: { status: 'invitationOnly' }, ending: { message: 'invitationOnly', keys: KEYS } },
    {
      result: { status: 'failed', reason: 'token.audience' },
      ending: { message: 'failed', reason: 'token.audience' },
    },
    { result: { status: 'refused', reason: 'full' }, ending: { message: 'refused.full' } },
    { result: { status: 'refused', reason: 'new one' }, ending: { message: 'failed' } },
    { result: { status: 'pending' }, ending: { message: 'expired' } },
  ])('ends on $ending for $result', ({ result, ending }) => {
    expect(endingOf({ result, keys: KEYS })).toEqual(ending);
  });
});

describe('ssoWords', () => {
  it('names the provider and the server', () => {
    expect(ssoWords(en, CONFIG, 'p0')).toEqual({ provider: 'Keycloak', server: 'Home' });
  });

  it.each([null, 'p1', 'p9'])('has a general word for the provider %s', (provider) => {
    expect(ssoWords(en, CONFIG, provider).provider).toBe('your provider');
  });

  it('has general words for both while nothing is known', () => {
    expect(ssoWords(en)).toEqual({ provider: 'your provider', server: 'KROMA' });
  });
});

describe('claimMethods', () => {
  it('always offers the password, the passkeys of a server that takes them, and no provider', () => {
    expect(claimMethods(CONFIG)).toEqual({ methods: [PASSWORD, PASSKEY] });
  });

  it('offers no passkey where the server takes none', () => {
    expect(claimMethods({ ...CONFIG, signIn: { methods: [] } })).toEqual({ methods: [PASSWORD] });
  });

  it('offers what an older server takes while nothing is known', () => {
    expect(claimMethods(null)).toEqual({ methods: [PASSWORD, PASSKEY] });
  });
});
