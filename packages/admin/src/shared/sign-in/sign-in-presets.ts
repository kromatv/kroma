import type { PresetView } from '@kromatv/client/sso';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';

/** Every provider the server knows by name. A preset fills the form for its
 * provider and says how the button looks; it changes nothing about how the
 * provider is spoken to. */
export type PresetCatalog = readonly PresetView[];

/** What is said under the picker for a provider that was run against KROMA. */
export const PRESET_NOTES: Readonly<Record<string, MessageKey>> = {
  authelia: 'admin.signInPresetAuthelia',
  authentik: 'admin.signInPresetAuthentik',
  casdoor: 'admin.signInPresetCasdoor',
  dex: 'admin.signInPresetDex',
  forgejo: 'admin.signInPresetForgejo',
  fusionauth: 'admin.signInPresetFusionauth',
  gitea: 'admin.signInPresetGitea',
  keycloak: 'admin.signInPresetKeycloak',
  logto: 'admin.signInPresetLogto',
  nextcloud: 'admin.signInPresetNextcloud',
  'pocket-id': 'admin.signInPresetPocketId',
  rauthy: 'admin.signInPresetRauthy',
  zitadel: 'admin.signInPresetZitadel',
};

/** The preset `id` names, or `undefined` for a provider with no preset and
 * for a preset the server does not know. */
export function presetOf(catalog: PresetCatalog, id: string): PresetView | undefined {
  return catalog.find((preset) => preset.id === id);
}

/** A server path to the mark of the preset `id`, or `null` when it has none. */
export function markOf(catalog: PresetCatalog, id: string): string | null {
  return presetOf(catalog, id)?.logo ?? null;
}

const DEFAULT_GROUP_CLAIM = 'groups';

/** The fields a preset fills in a provider. */
export type PresetStart = Pick<
  ProviderForm,
  'preset' | 'icon' | 'label' | 'issuer' | 'groupClaim'
> & {
  scopes: readonly string[];
};

const NO_PRESET: PresetStart = {
  preset: '',
  icon: 'key',
  label: '',
  issuer: '',
  groupClaim: DEFAULT_GROUP_CLAIM,
  scopes: [],
};

/** What a provider starts from under `preset`, or under none. */
export function startOf(preset: PresetView | undefined): PresetStart {
  if (!preset) {
    return NO_PRESET;
  }
  const { id, icon, label, issuer, groupClaim, scopes } = preset;
  return { preset: id, icon, label, issuer, groupClaim, scopes };
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

const untouched = (value: string, start: string) => !value.trim() || value === start;

function connectionPatch(
  provider: ProviderForm,
  from: PresetStart,
  to: PresetStart,
): Partial<ProviderForm> {
  const patch: Partial<ProviderForm> = {};
  if (!provider.fromEnv && untouched(provider.issuer, from.issuer)) {
    patch.issuer = to.issuer;
  }
  if (untouched(provider.groupClaim, from.groupClaim)) {
    patch.groupClaim = to.groupClaim;
  }
  if (sameList(provider.scopes, from.scopes)) {
    patch.scopes = [...to.scopes];
  }
  return patch;
}

/** What choosing the preset `next` changes in `provider`, which `previous`
 * had shaped: the preset itself, and each field still as `previous` left it.
 * A field the admin made their own stays, and so does the address of a
 * provider from the environment. */
export function presetPatch(
  provider: ProviderForm,
  previous: PresetView | undefined,
  next: PresetView | undefined,
): Partial<ProviderForm> {
  const from = startOf(previous);
  const to = startOf(next);
  const renamed = next && untouched(provider.label, from.label);
  return {
    preset: to.preset,
    icon: next ? to.icon : provider.icon,
    ...(renamed ? { label: to.label } : {}),
    ...connectionPatch(provider, from, to),
  };
}

/** The icons a provider's button can carry when it has no picture. */
export const PROVIDER_ICONS: readonly { icon: IconName; labelKey: MessageKey }[] = [
  { icon: 'key', labelKey: 'admin.signInIconKey' },
  { icon: 'shield-lock', labelKey: 'admin.signInIconShield' },
  { icon: 'home', labelKey: 'admin.signInIconHome' },
  { icon: 'users', labelKey: 'admin.signInIconFamily' },
  { icon: 'building', labelKey: 'admin.signInIconWork' },
  { icon: 'cloud', labelKey: 'admin.signInIconCloud' },
  { icon: 'fingerprint', labelKey: 'admin.signInIconFingerprint' },
  { icon: 'id', labelKey: 'admin.signInIconBadge' },
];
