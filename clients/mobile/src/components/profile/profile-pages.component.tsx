import { isAnyAdmin } from '@kromatv/module-sdk';
import { useFormat } from '@kromatv/ui';
import { type IconName, ListRow, useSidebar } from '@kromatv/ui/kit';
import { type Href, useRouter } from 'expo-router';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useAppModulePages } from '#mobile/lib/modules/app-module-pages';
import { useSession } from '#mobile/lib/session';
import { SettingRow } from '#mobile/components/setting-row.component';

interface PageRowProps {
  icon: IconName;
  label: string;
  value?: string;
  to: Href;
}

function PageRow({ to, ...row }: Readonly<PageRowProps>) {
  const router = useRouter();
  return <SettingRow {...row} onPress={() => router.push(to)} />;
}

/** The pages of the account tab, after the switch to another profile. A Kids
 *  session has no profile lock and pairs no television. */
export function ProfilePages({ kids }: Readonly<{ kids: boolean }>) {
  const t = useT();
  const fmt = useFormat();
  const { entries, totalBytes } = useDownloads();
  const { user, switchProfile } = useSession();
  const held = entries.length > 0 ? fmt.bytes(totalBytes) : undefined;

  return (
    <ListRow.Group>
      <SettingRow icon="users" label={t('nav.changeProfile')} onPress={() => switchProfile()} />
      {kids ? null : <PageRow icon="lock" label={t('account.profileLock')} to="/profile-pin" />}
      <PageRow icon="download" label={t('offline.downloads')} value={held} to="/downloads" />
      {kids ? null : <PageRow icon="device-tv" label={t('connect.title')} to="/connect-device" />}
      <PageRow icon="settings" label={t('nav.settings')} to="/settings" />
      {isAnyAdmin(user) ? <PageRow icon="server" label={t('nav.server')} to="/admin" /> : null}
    </ListRow.Group>
  );
}

/** The pages modules add, where no sidebar stands beside the tab to list them. */
export function ModulePages() {
  const pages = useAppModulePages();
  const { narrow } = useSidebar();
  if (!narrow || pages.length === 0) {
    return null;
  }
  return (
    <ListRow.Group>
      {pages.map((page) => (
        <PageRow key={page.key} icon={page.icon} label={page.label} to={page.href} />
      ))}
    </ListRow.Group>
  );
}
