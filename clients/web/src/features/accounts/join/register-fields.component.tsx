import { CredentialFields } from '@kromatv/app';
import type { AccountAvatar } from '@kromatv/client/accounts';
import { AvatarTile } from '#web/features/accounts/join/avatar-tile.component';
import type { NewAccount } from '#web/features/accounts/join/new-account';

interface RegisterFieldsProps {
  account: NewAccount;
  /** The avatar the account starts with unless another picture is picked. */
  suggested: AccountAvatar | null;
  onChange: (typed: Partial<NewAccount>) => void;
}

/** The picture, the email, the name and the password of a new account. */
export function RegisterFields(props: Readonly<RegisterFieldsProps>) {
  const { account, suggested, onChange } = props;
  return (
    <>
      <AvatarTile
        username={account.username}
        email={account.email}
        picture={account.picture ?? suggested}
        onPick={(picture) => onChange({ picture })}
      />
      <CredentialFields value={account} onChange={onChange} />
    </>
  );
}
