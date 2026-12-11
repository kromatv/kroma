// Presentation only; auth calls and phase switching stay in sign-in.

import {
  DEFAULT_SIGN_IN_METHODS,
  type SignInButton,
  type SignInMethods,
} from '@kromatv/client/accounts';
import { signInLayout } from '@kromatv/core';
import { Box, Button, OtpField, Spinner, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';
import { Avatar } from './avatar.component';
import { CredentialsChoices, type Identity } from './credentials-choices.component';
import { OnboardingBox, OnboardingTitle } from './onboarding-screen.component';
import { ErrorBanner } from './ui';

const noImage = () => null;

function IdentityHeader({
  identity,
  subtitle,
}: Readonly<{ identity: Identity; subtitle?: string }>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.identity}>
      <Avatar uri={identity.avatarUri} name={identity.name} size={72} />
      <Text style={s.name}>{identity.name}</Text>
      {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
    </Box>
  );
}

export function PinPhase({
  identity,
  pin,
  disabled,
  checking,
  error,
  onChange,
}: Readonly<{
  identity: Identity;
  pin: string;
  disabled: boolean;
  checking: boolean;
  error: string | null;
  onChange(next: string): void;
}>) {
  const t = useT();
  return (
    <OnboardingBox>
      <IdentityHeader identity={identity} subtitle={t('auth.pinRequired')} />
      {/* The column stretches its children (the phases below hand it
          full-width fields), so the code row has to size to its slots and
          centre itself under the avatar rather than sit against the margin. */}
      <OtpField.Root
        self="center"
        maxLength={4}
        value={pin}
        onValueChange={onChange}
        mask
        disabled={disabled}
        physicalKeyboard
        autoFocus
      />
      {checking ? (
        <Box self="center">
          <Spinner size={24} color="textMuted" />
        </Box>
      ) : null}
      <ErrorBanner message={error} />
    </OnboardingBox>
  );
}

/** The sign-in form. The providers' buttons form one group and the password
 * fields another, in the order the server lists them, and the group that comes
 * first carries the main action. A server with passwords off shows a link that
 * opens the fields for an admin. Passkeys have no prompt on this app. */
export function CredentialsPhase({
  identity,
  serverLabel,
  identifier,
  password,
  busy,
  providerBusy = false,
  error,
  notice = null,
  methods = DEFAULT_SIGN_IN_METHODS,
  resolveImage = noImage,
  onIdentifier,
  onPassword,
  onSubmit,
  onProvider,
}: Readonly<{
  identity: Identity | null;
  serverLabel: string | null;
  identifier: string;
  password: string;
  busy: boolean;
  providerBusy?: boolean;
  error: string | null;
  notice?: string | null;
  methods?: SignInMethods;
  resolveImage?: (path: string) => string | null;
  onIdentifier(next: string): void;
  onPassword(next: string): void;
  onSubmit(): void;
  onProvider?(provider: SignInButton): void;
}>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const [opened, setOpened] = useState(false);
  const typing = signInLayout(methods, { passkey: false }).password || opened;
  const entry = { identity, identifier, password, busy, onIdentifier, onPassword, onSubmit };
  return (
    <OnboardingBox>
      {identity ? (
        <IdentityHeader identity={identity} />
      ) : (
        <OnboardingTitle title={t('auth.signinTitle')} subtitle={serverLabel} />
      )}
      {notice ? <Text style={s.notice}>{notice}</Text> : null}
      <ErrorBanner message={error} />
      <CredentialsChoices
        methods={methods}
        typing={typing}
        entry={entry}
        providerBusy={providerBusy}
        resolveImage={resolveImage}
        onProvider={onProvider}
      />
      {typing ? null : (
        <Button variant="ghost" label={t('auth.usePassword')} onPress={() => setOpened(true)} />
      )}
    </OnboardingBox>
  );
}

const sDefinition = styles({
  identity: { align: 'center', gap: spacing.xs, mb: spacing.xs },
  name: { ...type.heading, mt: 6 },
  subtitle: { ...type.caption, mt: 4, textAlign: 'center' },
  notice: { ...type.caption, textAlign: 'center' },
});
