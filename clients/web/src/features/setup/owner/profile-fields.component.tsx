import { useT } from '@kromatv/ui';
import { Field } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { OwnerProfile } from '#web/features/setup/owner/owner-account';

interface FieldsProps {
  profile: OwnerProfile;
  onChange: (change: Partial<OwnerProfile>) => void;
  onSubmit?: () => void;
  children?: ReactNode;
}

/** The owner's name and email. What `children` says is drawn under the email. */
export function ProfileFields({ profile, onChange, onSubmit, children }: Readonly<FieldsProps>) {
  const t = useT();
  return (
    <>
      <Field.Root size="md" label={t('setup.ownerName')}>
        <Field.Input
          icon="user"
          autoComplete="username"
          value={profile.username}
          onValueChange={(username) => onChange({ username })}
          onSubmit={onSubmit}
        />
      </Field.Root>
      <Field.Root size="md" label={t('setup.ownerEmail')}>
        <Field.Input
          type="email"
          icon="mail"
          autoComplete="email"
          value={profile.email}
          onValueChange={(email) => onChange({ email })}
          onSubmit={onSubmit}
        />
        {children}
      </Field.Root>
    </>
  );
}
