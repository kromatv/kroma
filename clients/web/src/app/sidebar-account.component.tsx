import { useT } from '@kromatv/ui';
import { Icon, Menu, type MenuTriggerBind, Sidebar } from '@kromatv/ui/kit';
import { useRouterState } from '@tanstack/react-router';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useKidsSession } from '#web/shared/lib/providers/use-kids-session.hook';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

type Translate = ReturnType<typeof useT>;

/** The signed-in profile, and the account menu it opens. */
export function UserChip() {
  const t = useT();
  const { user, logout } = useAuth();
  const kids = useKidsSession();
  const href = useRouterState({ select: (s) => s.location.href });
  if (!user) {
    return null;
  }
  return (
    <Menu.Root label={t('nav.account')} align="start">
      <Menu.Trigger render={userChipTrigger(user, t('nav.account'))} />
      {kids ? null : settingsEntries(t)}
      <Menu.Item icon="users" label={t('nav.changeProfile')} asChild>
        <RouteLink to="/login" search={{ redirect: href }} />
      </Menu.Item>
      {kids ? null : signOutEntries(t, logout)}
    </Menu.Root>
  );
}

function settingsEntries(t: Translate) {
  return [
    <Menu.Item key="account" icon="user-circle" label={t('nav.accountSettings')} asChild>
      <RouteLink to="/account" />
    </Menu.Item>,
    <Menu.Item key="whats-new" icon="sparkles" label={t('releases.title')} asChild>
      <RouteLink to="/whats-new" />
    </Menu.Item>,
  ];
}

function signOutEntries(t: Translate, logout: () => Promise<void>) {
  return [
    <Menu.Separator key="separator" />,
    <Menu.Item
      key="logout"
      icon="logout"
      label={t('auth.logout')}
      tone="danger"
      onSelect={() => void logout()}
    />,
  ];
}

const userChipTrigger = (user: ChipUser, label: string) => (bind: MenuTriggerBind) => (
  <Sidebar.Item {...bind} label={`${user.username}, ${label}`}>
    <Sidebar.Leading>
      <UserAvatar name={user.username} avatarUrl={user.avatarUrl} seed={user.id} size={28} />
    </Sidebar.Leading>
    <Sidebar.Label>{user.username}</Sidebar.Label>
    <Sidebar.Hint>{label}</Sidebar.Hint>
    <Sidebar.Trailing>
      <Icon name="selector" size={16} color="textDim" />
    </Sidebar.Trailing>
  </Sidebar.Item>
);

interface ChipUser {
  id: string;
  username: string;
  avatarUrl?: string | null;
}
