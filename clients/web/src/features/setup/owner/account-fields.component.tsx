import { useT } from '@kromatv/ui';
import { Box, Field } from '@kromatv/ui/kit';
import type { OwnerAccount } from '#web/features/setup/owner/owner-account';
import { ProfileFields } from '#web/features/setup/owner/profile-fields.component';

interface AccountFieldsProps {
  account: OwnerAccount;
  onChange: (change: Partial<OwnerAccount>) => void;
  onSubmit: () => void;
}

/** The three fields of a new owner. Enter in any of them sends the form. */
export function AccountFields({ account, onChange, onSubmit }: Readonly<AccountFieldsProps>) {
  const t = useT();
  return (
    <Box gap={18}>
      <ProfileFields profile={account} onChange={onChange} onSubmit={onSubmit} />
      <Field.Root size="md" label={t('setup.ownerPassword')}>
        <Field.Input
          type="password"
          icon="lock"
          autoComplete="new-password"
          value={account.password}
          onValueChange={(password) => onChange({ password })}
          onSubmit={onSubmit}
        />
        <Field.Hint>{t('setup.ownerPasswordHint')}</Field.Hint>
      </Field.Root>
    </Box>
  );
}
