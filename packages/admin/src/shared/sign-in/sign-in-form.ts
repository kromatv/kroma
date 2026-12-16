import type { Permission } from '@kromatv/client/accounts';
import type { LibraryId } from '@kromatv/client/media';
import type {
  MethodInput,
  MethodView,
  NewPeople,
  PresetView,
  ProviderId,
  SignInAdmin,
  SignInSave,
} from '@kromatv/client/sso';
import { startOf } from '#admin/shared/sign-in/sign-in-presets';

/** A built-in method while the admin edits it: only its switch and its place
 * in the list can change. */
export interface BuiltInForm {
  kind: 'password' | 'passkey';
  key: string;
  enabled: boolean;
}

/** A provider while the admin edits it. `id` is the server's, blank until
 * saved; `key` is this page's own handle, and `clientSecret` is blank unless
 * a new one was typed. */
export interface ProviderForm {
  kind: 'oidc';
  key: string;
  id: ProviderId | '';
  enabled: boolean;
  label: string;
  preset: string;
  icon: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  hasSecret: boolean;
  scopes: string[];
  groupClaim: string;
  requiredGroups: string[];
  newPeople: NewPeople;
  permissions: Permission[];
  libraries: LibraryId[] | null;
  tested: boolean;
  live: boolean;
  fromEnv: boolean;
}

export type MethodForm = BuiltInForm | ProviderForm;

/** The methods in the order the sign-in screen offers them. */
export interface SignInForm {
  methods: MethodForm[];
}

function fromView(method: MethodView): MethodForm {
  if (method.kind !== 'oidc') {
    return { kind: method.kind, key: method.kind, enabled: method.enabled };
  }
  return {
    ...method,
    key: `provider-${method.id}`,
    clientSecret: '',
  };
}

export function toForm(config: SignInAdmin): SignInForm {
  return { methods: config.methods.map(fromView) };
}

/** A new provider, filled by the preset the admin picked. */
export function emptyProvider(key: string, preset?: PresetView): ProviderForm {
  const start = startOf(preset);
  return {
    kind: 'oidc',
    key,
    id: '',
    enabled: true,
    ...start,
    scopes: [...start.scopes],
    clientId: '',
    clientSecret: '',
    hasSecret: false,
    requiredGroups: [],
    newPeople: 'invite',
    permissions: ['playback'],
    libraries: null,
    tested: false,
    live: false,
    fromEnv: false,
  };
}

/** `methods` with the one at `from` moved one place up or down. The same
 * list when that would take it past either end. */
export function moved(methods: readonly MethodForm[], from: number, by: -1 | 1): MethodForm[] {
  const to = from + by;
  const next = [...methods];
  const [taken] = next.splice(from, 1);
  if (!taken || to < 0 || to >= methods.length) {
    return [...methods];
  }
  next.splice(to, 0, taken);
  return next;
}

/** `methods` with `added` after the last provider, so a new one opens beside
 * the others rather than under the built-in methods. */
export function withProvider(methods: readonly MethodForm[], added: ProviderForm): MethodForm[] {
  const after = methods.reduce((at, method, index) => (method.kind === 'oidc' ? index + 1 : at), 0);
  return [...methods.slice(0, after), added, ...methods.slice(after)];
}

export function providersOf(form: SignInForm): ProviderForm[] {
  return form.methods.filter((method) => method.kind === 'oidc');
}

function toInput(method: MethodForm): MethodInput {
  if (method.kind !== 'oidc') {
    return { kind: method.kind, enabled: method.enabled };
  }
  return {
    kind: 'oidc',
    id: method.id,
    enabled: method.enabled,
    label: method.label.trim(),
    preset: method.preset,
    icon: method.icon,
    issuer: method.issuer.trim(),
    clientId: method.clientId.trim(),
    scopes: method.scopes,
    groupClaim: method.groupClaim.trim(),
    requiredGroups: method.requiredGroups,
    newPeople: method.newPeople,
    permissions: method.permissions,
    libraries: method.libraries,
    ...(method.clientSecret ? { clientSecret: method.clientSecret } : {}),
  };
}

export function toSave(form: SignInForm): SignInSave {
  return { methods: form.methods.map(toInput) };
}

/** Whether `form` would save anything `saved` does not already hold. */
export function isDirty(form: SignInForm, saved: SignInForm): boolean {
  return JSON.stringify(toSave(form)) !== JSON.stringify(toSave(saved));
}
