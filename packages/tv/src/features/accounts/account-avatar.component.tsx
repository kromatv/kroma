import { movingAvatar, type StoredSession } from '@kromatv/client/accounts';
import { Avatar } from '@kromatv/ui/kit';
import { artUrl } from '#tv/shared/ui';

interface AccountAvatarProps {
  account: StoredSession;
  size: number;
  roundness: number;
}

/** The picture of a remembered profile, read from the server it belongs to. */
export function AccountAvatar({ account, ...shape }: Readonly<AccountAvatarProps>) {
  const { id, username, avatarUrl } = account.user;
  const src = artUrl(account.serverUrl ?? '', avatarUrl);
  return <Avatar {...shape} name={username} seed={id} src={src} motion={movingAvatar(src)} />;
}
