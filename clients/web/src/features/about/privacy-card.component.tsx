import { SettingsSection } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { OutsideLink } from '#web/shared/ui/outside-link.component';

const POLICY = 'https://kroma.tv/privacy';

/** What KROMA collects, which is nothing, and the full policy. */
export function PrivacyCard() {
  const t = useT();
  return (
    <SettingsSection title={t('about.privacyTitle')} hint={t('about.privacyBody')}>
      <ListRow.Group size="sm">
        <ListRow.Root asChild chevron="external-link">
          <OutsideLink to={POLICY}>
            <ListRow.Label>{t('about.privacyRead')}</ListRow.Label>
          </OutsideLink>
        </ListRow.Root>
      </ListRow.Group>
    </SettingsSection>
  );
}
