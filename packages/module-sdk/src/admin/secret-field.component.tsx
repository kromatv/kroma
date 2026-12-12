import { useT } from '@kromatv/ui';
import { Field } from '@kromatv/ui/kit';

interface SecretFieldProps {
  configured: boolean;
  masked: boolean;
  value: string;
  onValueChange: (next: string) => void;
  onBlur?: () => void;
}

/** The entry a write-only credential is pasted into: one hidden line for a
 *  password, a wrapping box for a PEM key or a service-account JSON. It never
 *  holds the stored value, which the server does not send back. */
export function SecretField({
  configured,
  masked,
  value,
  onValueChange,
  onBlur,
}: Readonly<SecretFieldProps>) {
  const t = useT();
  const placeholder = configured ? t('admin.secretReplace') : undefined;
  return (
    <Field.Root
      label={t(configured ? 'admin.secretReplace' : 'admin.secretUnset')}
      hideLabel
      value={value}
      onValueChange={onValueChange}
    >
      {masked ? (
        <Field.Input type="password" autoComplete="off" placeholder={placeholder} onBlur={onBlur} />
      ) : (
        <Field.Textarea rows={3} placeholder={placeholder} onBlur={onBlur} />
      )}
    </Field.Root>
  );
}
