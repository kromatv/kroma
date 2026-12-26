import { DeleteAccount } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, ListRow } from '@kromatv/ui/kit';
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
import { PinRow } from '#web/features/accounts/account/pin-row.component';
import { PreferencesCard } from '#web/features/accounts/account/preferences-card.component';
import { ProfileSection } from '#web/features/accounts/account/profile-section.component';
import { PasswordRow } from '#web/features/accounts/account/password-row.component';
import { SessionsCard } from '#web/features/accounts/account/sessions-card.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { PageFrame } from '#web/shared/ui';
import { SettingsColumn } from '#web/shared/ui/page/settings-column.component';

interface SectionProps {
  pinAsked?: boolean;
}

function SecuritySection({ pinAsked }: Readonly<SectionProps>) {
  const { logout } = useAuth();
  return (
    <>
      <ListRow.Group>
        <PasswordRow />
        <PinRow asked={pinAsked} />
      </ListRow.Group>
      <PasskeysCard />
      <IdentitiesCard />
      <DeleteAccount onDeleted={() => void logout()} />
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
      <SettingsColumn>
        <AccountHeader />
        <AccountTabs {...tabs} />
        <Box key={user.id} gap={28}>
          <Section pinAsked={pinAsked} />
        </Box>
      </SettingsColumn>
    </PageFrame>
  );
}
