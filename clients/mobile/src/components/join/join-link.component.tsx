import { Button } from '@kromatv/ui/kit';
import { OnboardingField } from '#mobile/components/onboarding-field.component';
import { OnboardingBox, OnboardingTitle } from '#mobile/components/onboarding-screen.component';
import { useT } from '#mobile/lib/i18n';
import type { InvitationLink } from './use-invitation.hook';

/** Where an invited person pastes the link they received. */
export function JoinLink({ invitation }: Readonly<{ invitation: InvitationLink }>) {
  const t = useT();
  const { link, busy, error, edit, open } = invitation;
  return (
    <OnboardingBox>
      <OnboardingTitle title={t('auth.joinKroma')} subtitle={t('auth.inviteLinkPaste')} />
      <OnboardingField
        icon="link"
        label={t('admin.inviteLink')}
        example={`https://${t('connect.serverPlaceholder')}/join`}
        error={error}
        value={link}
        onValueChange={edit}
        onSubmit={open}
      />
      <Button label={t('flow.continue')} onPress={open} loading={busy} disabled={!link.trim()} />
    </OnboardingBox>
  );
}
