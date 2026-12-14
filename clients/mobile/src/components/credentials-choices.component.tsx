import type { SignInButton, SignInMethods } from '@kromatv/client/accounts';
import { type SignInLayout, signInLayout } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { Box, Button, Field, type IconName, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';
import { ProviderButton } from './provider-button.component';

/** Who is signing in, when the form already knows: their name and picture. */
export type Identity = { name: string; avatarUri: string | null };

/** What the password fields hold and do: who is signing in when the form
 * already knows, what was typed, and whether a sign-in is on its way. */
export interface PasswordEntry {
  identity: Identity | null;
  identifier: string;
  password: string;
  busy: boolean;
  onIdentifier: (next: string) => void;
  onPassword: (next: string) => void;
  onSubmit: () => void;
}

interface EntrySpec {
  icon: IconName;
  label: MessageKey;
  autoComplete: 'username' | 'current-password';
  keyboardType?: 'email-address';
  type?: 'password';
}

const IDENTIFIER: EntrySpec = {
  icon: 'user',
  label: 'auth.emailOrUsername',
  autoComplete: 'username',
  keyboardType: 'email-address',
};

const SECRET: EntrySpec = {
  icon: 'lock',
  label: 'auth.password',
  autoComplete: 'current-password',
  type: 'password',
};

interface EntryFieldProps {
  spec: EntrySpec;
  value: string;
  autoFocus: boolean;
  onValueChange(next: string): void;
  onSubmit?(): void;
}

function EntryField({
  spec,
  value,
  autoFocus,
  onValueChange,
  onSubmit,
}: Readonly<EntryFieldProps>) {
  const t = useT();
  const { label, ...input } = spec;
  return (
    <Field.Root w="100%" label={t(label)} hideLabel value={value} onValueChange={onValueChange}>
      <Field.Input {...input} placeholder={t(label)} autoFocus={autoFocus} onSubmit={onSubmit} />
    </Field.Root>
  );
}

function LoginButton({ entry, primary }: Readonly<{ entry: PasswordEntry; primary: boolean }>) {
  const t = useT();
  const { identity, identifier, password, busy } = entry;
  return (
    <Button
      variant={primary ? 'primary' : 'glass'}
      label={busy ? t('auth.loggingIn') : t('auth.login')}
      onPress={entry.onSubmit}
      loading={busy}
      disabled={!password || (!identity && !identifier.trim())}
    />
  );
}

function PasswordFields({
  primary,
  focused,
  ...entry
}: Readonly<PasswordEntry & { primary: boolean; focused: boolean }>) {
  const { identity, identifier, password } = entry;
  return (
    <>
      {identity ? null : (
        <EntryField
          spec={IDENTIFIER}
          value={identifier}
          autoFocus={focused}
          onValueChange={entry.onIdentifier}
        />
      )}
      <EntryField
        spec={SECRET}
        value={password}
        autoFocus={focused && identity !== null}
        onValueChange={entry.onPassword}
        onSubmit={entry.onSubmit}
      />
      <LoginButton entry={entry} primary={primary} />
    </>
  );
}

function OrRule() {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box style={s.rule}>
      <Box style={s.line} />
      <Text style={s.or}>{t('auth.or')}</Text>
      <Box style={s.line} />
    </Box>
  );
}

function providersIn(layout: SignInLayout): SignInButton[] {
  return layout.presses.flatMap((press) => (press.kind === 'provider' ? [press.provider] : []));
}

function fieldsTakeFocus({
  layout,
  formLeads,
  inert,
}: Readonly<{ layout: SignInLayout; formLeads: boolean; inert: boolean }>): boolean {
  return !inert && (formLeads || !layout.password);
}

interface ProviderGroupProps {
  providers: readonly SignInButton[];
  primary: boolean;
  busy: boolean;
  providerBusy: boolean;
  resolveImage: (path: string) => string | null;
  onProvider?(provider: SignInButton): void;
}

function ProviderGroup({
  providers,
  primary,
  busy,
  providerBusy,
  resolveImage,
  onProvider,
}: Readonly<ProviderGroupProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.group}>
      {providers.map((provider, index) => (
        <ProviderButton
          key={provider.id}
          provider={provider}
          primary={primary && index === 0}
          disabled={busy || providerBusy}
          loading={providerBusy}
          resolve={resolveImage}
          onPress={() => onProvider?.(provider)}
        />
      ))}
    </Box>
  );
}

function InOrder({ lead, other }: Readonly<{ lead: ReactNode; other: ReactNode }>) {
  return (
    <>
      {lead}
      {lead && other ? <OrRule /> : null}
      {other}
    </>
  );
}

/** What the sign-in form offers for `methods`, the way `CredentialsChoices`
 * draws it. */
export interface CredentialsChoicesProps {
  methods: SignInMethods;
  typing: boolean;
  entry: PasswordEntry;
  providerBusy: boolean;
  resolveImage: (path: string) => string | null;
  onProvider?(provider: SignInButton): void;
  inert?: boolean;
}

/** The providers' buttons as one group and, while `typing`, the password
 * fields as another, in the order the server lists them, with the rule
 * between the two. The group that comes first carries the main action. A
 * provider shows only with `onProvider` to press. `inert` draws them for a
 * look only: no field takes the focus. */
export function CredentialsChoices({
  methods,
  typing,
  entry,
  inert = false,
  ...press
}: Readonly<CredentialsChoicesProps>) {
  const s = useStyles(sDefinition);
  const layout = signInLayout(methods, { passkey: false });
  const providers = press.onProvider ? providersIn(layout) : [];
  const formLeads = layout.lead === 'password' || providers.length === 0;
  const buttons =
    providers.length > 0 ? (
      <ProviderGroup providers={providers} primary={!formLeads} busy={entry.busy} {...press} />
    ) : null;
  const focused = fieldsTakeFocus({ layout, formLeads, inert });
  const fields = typing ? (
    <Box style={s.group}>
      <PasswordFields {...entry} primary={formLeads} focused={focused} />
    </Box>
  ) : null;
  return formLeads ? (
    <InOrder lead={fields} other={buttons} />
  ) : (
    <InOrder lead={buttons} other={fields} />
  );
}

const sDefinition = styles({
  group: { gap: spacing.sm },
  rule: { row: true, align: 'center', gap: spacing.sm },
  line: { flex: 1, h: 1, bg: 'border' },
  or: { ...type.caption, color: 'textDim' },
});
