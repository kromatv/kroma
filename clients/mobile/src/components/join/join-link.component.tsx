import { Button, Field } from '@kromatv/ui/kit';
import { OnboardingBox, OnboardingTitle } from '#mobile/components/onboarding-screen.component';
import { ErrorBanner } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import type { InvitationLink } from './use-invitation.hook';

/** Where an invited person pastes the link they received. */
export function JoinLink({ invitation }: Readonly<{ invitation: InvitationLink }>) {
  const t = useT();
  const { link, busy, error, edit, open } = invitation;
  const label = t('admin.inviteLink');
  return (
    <OnboardingBox>
      <OnboardingTitle title={t('auth.joinKroma')} subtitle={t('auth.inviteLinkPaste')} />
      <Field.Root label={label} hideLabel value={link} onValueChange={edit}>
        <Field.Input type="url" icon="link" placeholder={label} autoFocus onSubmit={open} />
      </Field.Root>
      <ErrorBanner message={error} />
      <Button label={t('flow.continue')} onPress={open} loading={busy} disabled={!link.trim()} />
    </OnboardingBox>
  );
}
