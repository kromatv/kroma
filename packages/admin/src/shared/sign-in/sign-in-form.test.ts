import { ProviderId, type SignInAdmin } from '@kromatv/client/sso';
import { describe, expect, it } from 'vitest';
import {
  emptyProvider,
  isDirty,
  moved,
  providersOf,
  type SignInForm,
  toForm,
  toSave,
} from '#admin/shared/sign-in/sign-in-form';
import { fixturePreset, PRESETS } from '#admin/shared/sign-in/sign-in-presets.fixture';

const config: SignInAdmin = {
  redirectUris: ['https://kroma.example/api/auth/sso/callback'],
  presets: PRESETS,
  methods: [
    { kind: 'password', id: 'password', enabled: true },
    { kind: 'passkey', id: 'passkey', enabled: false },
    {
      kind: 'oidc',
      id: ProviderId.parse('p0'),
      enabled: true,
      label: 'Home',
      preset: 'keycloak',
      icon: 'home',
      issuer: 'https://id.example',
      clientId: 'kroma',
      hasSecret: true,
      scopes: ['offline_access', 'custom'],
      groupClaim: 'groups',
      requiredGroups: ['Family members', 'admins'],
      newPeople: 'ask',
      permissions: ['playback'],
      libraries: null,
      tested: true,
      live: true,
      fromEnv: false,
    },
  ],
};

function relabelled(form: SignInForm, label: string): SignInForm {
  return {
    methods: form.methods.map((m) => (m.kind === 'oidc' ? { ...m, label, live: false } : m)),
  };
}

describe('the sign-in form', () => {
  it('keeps the methods in the order the server gave them', () => {
    expect(toForm(config).methods.map((m) => m.kind)).toEqual(['password', 'passkey', 'oidc']);
    expect(toSave(toForm(config)).methods.slice(0, 2)).toEqual([
      { kind: 'password', enabled: true },
      { kind: 'passkey', enabled: false },
    ]);
  });

  it('shows the two lists as the text an admin would type', () => {
    const provider = providersOf(toForm(config))[0];

    expect(provider?.scopes).toEqual(['offline_access', 'custom']);
    expect(provider?.requiredGroups).toEqual(['Family members', 'admins']);
    expect(provider?.clientSecret).toBe('');
  });

  it('saves back what it was given, and says nothing of a secret nobody typed', () => {
    const saved = toSave(toForm(config)).methods[2];

    expect(saved).toMatchObject({
      kind: 'oidc',
      preset: 'keycloak',
      scopes: ['offline_access', 'custom'],
      requiredGroups: ['Family members', 'admins'],
    });
    expect(saved && 'clientSecret' in saved).toBe(false);
    expect(saved && 'live' in saved).toBe(false);
    expect(saved && 'image' in saved).toBe(false);
  });

  it('sends a secret once one is typed', () => {
    const typed = toForm(config);
    for (const method of typed.methods) {
      if (method.kind === 'oidc') {
        method.clientSecret = 'new';
      }
    }

    expect(toSave(typed).methods[2]).toMatchObject({ clientSecret: 'new' });
  });

  it('is dirty once something that saves has changed, and not for what does not', () => {
    const saved = toForm(config);

    expect(isDirty(saved, saved)).toBe(false);
    expect(isDirty(relabelled(saved, 'Work'), saved)).toBe(true);
    expect(isDirty(relabelled(saved, ' Home '), saved)).toBe(false);
    expect(isDirty({ methods: moved(saved.methods, 2, -1) }, saved)).toBe(true);
  });

  it('starts a new provider asking an admin first, enabled, with no id', () => {
    const fresh = emptyProvider('draft-0');

    expect(fresh.id).toBe('');
    expect(fresh.newPeople).toBe('invite');
    expect(fresh.enabled).toBe(true);
    expect(fresh.permissions).toEqual(['playback']);
  });

  it('starts a provider picked from a preset with everything the preset fills', () => {
    const entra = emptyProvider('draft-0', fixturePreset('entra'));

    expect(entra).toMatchObject({
      preset: 'entra',
      label: 'Microsoft',
      icon: 'brand-windows',
      issuer: 'https://login.microsoftonline.com/TENANT_ID/v2.0',
      scopes: ['offline_access'],
      groupClaim: 'roles',
    });
  });
});

describe('moving a method', () => {
  const methods = toForm(config).methods;
  const kinds = (list: typeof methods) => list.map((m) => m.kind);

  it('swaps it with its neighbour', () => {
    expect(kinds(moved(methods, 2, -1))).toEqual(['password', 'oidc', 'passkey']);
    expect(kinds(moved(methods, 0, 1))).toEqual(['passkey', 'password', 'oidc']);
  });

  it('leaves the list alone at either end', () => {
    expect(kinds(moved(methods, 0, -1))).toEqual(kinds(methods));
    expect(kinds(moved(methods, 2, 1))).toEqual(kinds(methods));
  });
});
