import { describe, expect, it } from 'vitest';
import { emptyProvider } from '#admin/shared/sign-in/sign-in-form';
import { markOf, presetOf, presetPatch } from '#admin/shared/sign-in/sign-in-presets';
import { fixturePreset, PRESETS } from '#admin/shared/sign-in/sign-in-presets.fixture';

describe('a preset', () => {
  it('is found by its id, with its mark', () => {
    expect(presetOf(PRESETS, 'google')?.name).toBe('Google');
    expect(markOf(PRESETS, 'google')).toBe('/api/auth/logos/google/light.png?v=1');
  });

  it('is nothing for an id the server does not know and for no id', () => {
    expect(presetOf(PRESETS, 'zitadel')).toBeUndefined();
    expect(markOf(PRESETS, 'zitadel')).toBeNull();
    expect(markOf(PRESETS, '')).toBeNull();
  });
});

describe('choosing another preset', () => {
  const keycloak = fixturePreset('keycloak');
  const entra = fixturePreset('entra');

  it('fills every field the admin has not made their own', () => {
    const untouched = emptyProvider('k', keycloak);

    expect(presetPatch(untouched, keycloak, entra)).toEqual({
      preset: 'entra',
      icon: 'brand-windows',
      label: 'Microsoft',
      issuer: 'https://login.microsoftonline.com/TENANT_ID/v2.0',
      groupClaim: 'roles',
      scopes: ['offline_access'],
    });
  });

  it('keeps what the admin typed', () => {
    const typed = {
      ...emptyProvider('k', keycloak),
      label: 'Work',
      issuer: 'https://sso.work.test/realms/staff',
      groupClaim: 'teams',
      scopes: ['custom'],
    };

    expect(presetPatch(typed, keycloak, entra)).toEqual({ preset: 'entra', icon: 'brand-windows' });
  });

  it('fills a form that was started with no preset', () => {
    const patch = presetPatch(emptyProvider('k'), undefined, keycloak);

    expect(patch.label).toBe('Keycloak');
    expect(patch.issuer).toBe('https://auth.example.com/realms/REALM');
  });

  it('clears the address the preset gave when the admin picks none, and keeps the name', () => {
    const patch = presetPatch(emptyProvider('k', keycloak), keycloak, undefined);

    expect(patch).toEqual({
      preset: '',
      icon: 'key',
      issuer: '',
      groupClaim: 'groups',
      scopes: [],
    });
  });

  it('never moves the address of a provider from the environment', () => {
    const fromEnv = { ...emptyProvider('k'), fromEnv: true };

    expect(presetPatch(fromEnv, undefined, entra).issuer).toBeUndefined();
  });
});
