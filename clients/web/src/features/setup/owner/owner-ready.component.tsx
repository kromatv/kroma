import { StepFailure } from '@kromatv/admin';
import { useT } from '@kromatv/ui';
import { Box, Field, GuidedFlow } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  isProfileValid,
  isSameProfile,
  type OwnerProfile,
} from '#web/features/setup/owner/owner-account';
import { ProfileFields } from '#web/features/setup/owner/profile-fields.component';
import { useOwnerAccount } from '#web/features/setup/owner/use-owner-account.hook';
import { StepFooter } from '#web/features/setup/step-footer.component';
import { StepHeader } from '#web/features/setup/step-header.component';

interface OwnerReadyProps {
  owner: OwnerProfile;
  onBack: () => void;
  onContinue: () => void;
}

/** Says that the owner's account exists, and saves a new name or email. */
export function OwnerReady({ owner, onBack, onContinue }: Readonly<OwnerReadyProps>) {
  const t = useT();
  const [profile, setProfile] = useState(owner);
  const { busy, error, save } = useOwnerAccount(onContinue);
  const changed = !isSameProfile(profile, owner);
  return (
    <>
      <StepHeader title={t('setup.ownerDoneTitle')} subtitle={t('setup.ownerDoneSub')} />
      <GuidedFlow.Panel>
        <Box gap={18}>
          <ProfileFields
            profile={profile}
            onChange={(change) => setProfile({ ...profile, ...change })}
          >
            <Field.Hint>{t('setup.ownerPasswordLater')}</Field.Hint>
          </ProfileFields>
        </Box>
        <StepFailure error={error} />
      </GuidedFlow.Panel>
      <StepFooter onBack={onBack}>
        <GuidedFlow.Next
          label={changed ? t('setup.ownerSave') : undefined}
          loading={busy}
          disabled={!isProfileValid(profile)}
          onPress={() => (changed ? void save(profile) : onContinue())}
        />
      </StepFooter>
    </>
  );
}
