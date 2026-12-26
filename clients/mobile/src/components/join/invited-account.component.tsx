import { CredentialFields, JoinActions } from '@kromatv/app';
import { offersSignIn } from '@kromatv/client/accounts';
import { styles, Text } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { OnboardingBox, OnboardingTitle } from '#mobile/components/onboarding-screen.component';
import { hostOf } from '#mobile/components/sign-in-hooks';
import { ErrorBanner } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';
import type { OpenInvitation } from './use-invitation.hook';
import { useJoin } from './use-join.hook';

const s = styles({
  scroll: { grow: 0 },
  content: { gap: spacing.md, pb: spacing.md },
  note: { ...type.caption, textAlign: 'center' },
});

function placeOf({ serverName, serverUrl }: OpenInvitation): string {
  const host = hostOf(serverUrl);
  return serverName === host ? host : `${serverName} · ${host}`;
}

function JoinFields({ join }: Readonly<{ join: ReturnType<typeof useJoin> }>) {
  const t = useT();
  if (!offersSignIn(join.methods, 'password')) {
    return <Text style={s.note}>{t('auth.joinProviderOnly')}</Text>;
  }
  return <CredentialFields value={join.account} onChange={join.change} onSubmit={join.create} />;
}

/** The new account of an invited person: its fields where the server takes
 *  passwords, and the providers it can be made through instead. */
export function InvitedAccount({ invitation }: Readonly<{ invitation: OpenInvitation }>) {
  const t = useT();
  const join = useJoin(invitation);
  return (
    <OnboardingBox>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
      >
        <OnboardingTitle title={t('auth.joinKroma')} subtitle={placeOf(invitation)} />
        <JoinFields join={join} />
        {join.notice ? <Text style={s.note}>{join.notice}</Text> : null}
        <ErrorBanner message={join.error} />
        <JoinActions
          methods={join.methods}
          busy={join.busy}
          ready={join.ready}
          onCreate={join.create}
          onProvider={join.through}
        />
      </ScrollView>
    </OnboardingBox>
  );
}
