import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Field, type FieldInputProps } from '@kromatv/ui/kit';
import type { Credentials } from './credentials';

interface CredentialSpec extends Pick<FieldInputProps, 'icon' | 'type' | 'autoComplete'> {
  name: keyof Credentials;
  label: MessageKey;
  hint?: MessageKey;
}

const EMAIL: CredentialSpec = { name: 'email', label: 'auth.email', icon: 'mail', type: 'email' };

const USERNAME: CredentialSpec = {
  name: 'username',
  label: 'auth.username',
  icon: 'user',
  autoComplete: 'username',
};

const PASSWORD: CredentialSpec = {
  name: 'password',
  label: 'auth.password',
  hint: 'setup.ownerPasswordHint',
  icon: 'lock',
  type: 'password',
  autoComplete: 'new-password',
};

export interface CredentialFieldsProps {
  value: Credentials;
  onChange: (typed: Partial<Credentials>) => void;
  /** Runs on the return key of the last field. */
  onSubmit?: () => void;
}

function CredentialField({
  spec: { name, label, hint, ...input },
  value,
  onChange,
  onSubmit,
}: Readonly<CredentialFieldsProps & { spec: CredentialSpec }>) {
  const t = useT();
  return (
    <Field.Root
      w="100%"
      size="md"
      label={t(label)}
      hideLabel
      value={value[name]}
      onValueChange={(typed) => onChange({ [name]: typed })}
    >
      <Field.Input placeholder={t(label)} onSubmit={onSubmit} {...input} />
      {hint ? <Field.Hint>{t(hint)}</Field.Hint> : null}
    </Field.Root>
  );
}

/** The email, the name and the password of a new account. */
export function CredentialFields({ onSubmit, ...account }: Readonly<CredentialFieldsProps>) {
  return (
    <>
      <CredentialField spec={EMAIL} {...account} />
      <CredentialField spec={USERNAME} {...account} />
      <CredentialField spec={PASSWORD} {...account} onSubmit={onSubmit} />
    </>
  );
}
