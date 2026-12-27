import { SettingsSection } from '@kromatv/app';
import type { PrefsUpdate } from '@kromatv/client/notifications';
import { prefsSections } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ListRow, Skeleton } from '@kromatv/ui/kit';
import { useState } from 'react';
import { NoteRow } from '#web/features/accounts/account/note-row.component';
import { NotificationCategory } from '#web/features/accounts/account/notification-category.component';
import { useNotificationPrefs } from '#web/features/accounts/account/use-notification-prefs.hook';

function useSavingPrefs() {
  const { prefs, save: send } = useNotificationPrefs({ enabled: true });
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const save = async (key: string, update: PrefsUpdate) => {
    setSaving(key);
    setFailed(false);
    try {
      await send(update);
    } catch {
      setFailed(true);
    } finally {
      setSaving(null);
    }
  };

  return { prefs, saving, failed, save };
}

/** The account's delivery matrix: one row per category, saying for each
 * channel how many of its kinds arrive that way, and the kinds themselves once
 * the row is opened. */
export function NotificationMatrix() {
  const t = useT();
  const { prefs, saving, failed, save } = useSavingPrefs();

  if (!prefs) {
    return <Skeleton h={128} radius="sm" />;
  }

  return (
    <SettingsSection title={t('notifications.settings')} hint={t('notifications.settingsHint')}>
      <ListRow.Group>
        {failed ? <NoteRow color="danger" text={t('account.saveFailed')} /> : null}
        {prefsSections(prefs).map((section) => (
          <NotificationCategory
            key={section.category.category}
            section={section}
            saving={saving}
            save={save}
          />
        ))}
      </ListRow.Group>
    </SettingsSection>
  );
}
