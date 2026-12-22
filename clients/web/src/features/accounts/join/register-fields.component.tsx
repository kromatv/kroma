import { useT } from '@kromatv/ui';
import { AvatarTile } from '#web/features/accounts/join/avatar-tile.component';
import type { NewAccount } from '#web/features/accounts/join/new-account';
import { PublicField } from '#web/features/accounts/public-field.component';

interface RegisterFieldsProps {
  account: NewAccount;
  onChange: (typed: Partial<NewAccount>) => void;
}

/** The photo, the email, the name and the password of a new account. */
export function RegisterFields({ account, onChange }: Readonly<RegisterFieldsProps>) {
  const t = useT();
  const { email, username } = account;
  const bind = (name: 'email' | 'username' | 'password') => ({
    value: account[name],
    onValueChange: (typed: string) => onChange({ [name]: typed }),
  });
  return (
    <>
      <AvatarTile username={username} email={email} onPick={(photo) => onChange({ photo })} />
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
