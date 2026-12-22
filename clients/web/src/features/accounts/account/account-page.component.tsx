import { useT } from '@kromatv/ui';
import { Box, EmptyState } from '@kromatv/ui/kit';
import type { ComponentType } from 'react';
import { AccountHeader } from '#web/features/accounts/account/account-header.component';
import type { AccountSection } from '#web/features/accounts/account/account-sections';
import {
  AccountTabs,
  type AccountTabsProps,
} from '#web/features/accounts/account/account-tabs.component';
import { IdentitiesCard } from '#web/features/accounts/account/identities-card.component';
import { NotificationsCard } from '#web/features/accounts/account/notifications-card.component';
import { PasskeysCard } from '#web/features/accounts/account/passkeys-card.component';
import { PinCard } from '#web/features/accounts/account/pin-card.component';
import { PreferencesCard } from '#web/features/accounts/account/preferences-card.component';
import { ProfileSection } from '#web/features/accounts/account/profile-section.component';
import { SecurityCard } from '#web/features/accounts/account/security-card.component';
import { SessionsCard } from '#web/features/accounts/account/sessions-card.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { PageFrame } from '#web/shared/ui';

const COLUMN = 920;

interface SectionProps {
  pinAsked?: boolean;
}

function SecuritySection({ pinAsked }: Readonly<SectionProps>) {
  return (
    <>
      <SecurityCard />
      <PasskeysCard />
      <IdentitiesCard />
      <PinCard asked={pinAsked} />
    </>
  );
}

const SECTION: Record<AccountSection, ComponentType<SectionProps>> = {
  profile: ProfileSection,
  preferences: PreferencesCard,
  notifications: NotificationsCard,
  security: SecuritySection,
  devices: SessionsCard,
};

function SignedOut() {
  const t = useT();
  return (
    <PageFrame>
      <EmptyState.Root icon="user-off">
        <EmptyState.Title>{t('account.signedOut')}</EmptyState.Title>
      </EmptyState.Root>
    </PageFrame>
  );
}

/** The settings of the account signed in, one section at a time. `pinAsked`
 * opens the new PIN of the security section at once. */
export function AccountPage({ pinAsked, ...tabs }: Readonly<AccountTabsProps & SectionProps>) {
  const { user } = useAuth();
  if (!user) {
    return <SignedOut />;
  }
  const Section = SECTION[tabs.section];
  return (
    <PageFrame pt={20}>
      <Box w="100%" maxW={COLUMN} self="center">
        <AccountHeader />
        <AccountTabs {...tabs} />
        {/* Keyed by account id so switching profiles re-seeds every form. */}
        <Box key={user.id} gap={16}>
          <Section pinAsked={pinAsked} />
        </Box>
      </Box>
    </PageFrame>
  );
}
