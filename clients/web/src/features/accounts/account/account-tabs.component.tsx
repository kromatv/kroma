import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, type IconName, SegmentGroup } from '@kromatv/ui/kit';
import { type CSSProperties, useEffect, useRef } from 'react';
import {
  ACCOUNT_SECTIONS,
  type AccountSection,
} from '#web/features/accounts/account/account-sections';

const FACE: Record<AccountSection, { label: MessageKey; icon: IconName }> = {
  profile: { label: 'account.profile', icon: 'user' },
  preferences: { label: 'account.preferences', icon: 'adjustments-horizontal' },
  notifications: { label: 'account.sectionNotifications', icon: 'bell' },
  security: { label: 'account.sectionSecurity', icon: 'shield-lock' },
  devices: { label: 'account.devices', icon: 'devices' },
};

const STRIP: CSSProperties = { overflowX: 'auto', scrollbarWidth: 'none', maxWidth: '100%' };

export interface AccountTabsProps {
  section: AccountSection;
  onSection: (section: AccountSection) => void;
}

/** The sections of the account page, on a strip that scrolls where they do not
 * all fit and keeps the open one in sight. */
export function AccountTabs({ section, onSection }: Readonly<AccountTabsProps>) {
  const t = useT();
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tabs = strip.current?.querySelectorAll('[role="radio"]');
    tabs
      ?.item(ACCOUNT_SECTIONS.indexOf(section))
      .scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [section]);

  return (
    <Box mt={28} mb={24} align="flex-start">
      <div ref={strip} style={STRIP}>
        <SegmentGroup.Root value={section} onValueChange={onSection} label={t('account.title')}>
          {ACCOUNT_SECTIONS.map((one) => (
            <SegmentGroup.Item key={one} value={one} icon={FACE[one].icon}>
              <SegmentGroup.Label>{t(FACE[one].label)}</SegmentGroup.Label>
            </SegmentGroup.Item>
          ))}
        </SegmentGroup.Root>
      </div>
    </Box>
  );
}
