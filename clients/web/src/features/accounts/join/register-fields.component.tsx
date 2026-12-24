import { useT } from '@kromatv/ui';
import type { AccountAvatar } from '@kromatv/client/accounts';
import { AvatarTile } from '#web/features/accounts/join/avatar-tile.component';
import type { NewAccount } from '#web/features/accounts/join/new-account';
import { PublicField } from '#web/features/accounts/public-field.component';

interface RegisterFieldsProps {
  account: NewAccount;
  /** The avatar the account starts with unless another picture is picked. */
  suggested: AccountAvatar | null;
  onChange: (typed: Partial<NewAccount>) => void;
}

function Credentials({ account, onChange }: Readonly<Omit<RegisterFieldsProps, 'suggested'>>) {
  const t = useT();
  const bind = (name: 'email' | 'username' | 'password') => ({
    value: account[name],
    onValueChange: (typed: string) => onChange({ [name]: typed }),
  });
  return (
    <>
      <PublicField label={t('auth.email')} type="email" icon="mail" {...bind('email')} />
      <PublicField
        label={t('auth.username')}
        icon="user"
        autoComplete="username"
        {...bind('username')}
      />
      <PublicField
        label={t('auth.passwordHint')}
        type="password"
        icon="lock"
        autoComplete="new-password"
        {...bind('password')}
      />
    </>
  );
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
      <Credentials account={account} onChange={onChange} />
    </>
  );
}
