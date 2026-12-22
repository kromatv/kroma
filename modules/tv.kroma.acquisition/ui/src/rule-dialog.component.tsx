import { useT } from '@kromatv/module-sdk';
import { Button, Dialog, Field, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface RuleDialogProps {
  title: string;
  hint: string;
  tabs?: ReactNode;
  ready: boolean;
  busy: boolean;
  children: ReactNode;
  onSave: () => void;
  onClose: () => void;
}

/** The dialog a named rule is written in: a quality profile, a custom format. */
export function RuleDialog(props: Readonly<RuleDialogProps>) {
  const { title, hint, tabs, ready, busy, children, onSave, onClose } = props;
  const t = useT();
  return (
    <Dialog.Root open onClose={onClose} width="lg" title={title}>
      <Dialog.Header>
        <Heading title={title} hint={hint} />
        {tabs}
      </Dialog.Header>
      <Dialog.Panel>{children}</Dialog.Panel>
      <Dialog.Footer>
        <Dialog.Actions>
          <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
          <Button
            icon="check"
            label={t('common.save')}
            loading={busy}
            disabled={!ready}
            onPress={onSave}
          />
        </Dialog.Actions>
      </Dialog.Footer>
    </Dialog.Root>
  );
}

function Heading({ title, hint }: Readonly<{ title: string; hint: string }>) {
  return (
    <>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="meta" color="textDim">
        {hint}
      </Text>
    </>
  );
}

interface RuleNameProps {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (next: string) => void;
}

/** The name of a rule, marked wrong while it is blank. */
export function RuleName({ label, placeholder, value, onChange }: Readonly<RuleNameProps>) {
  return (
    <Field.Root
      label={label}
      size="sm"
      value={value}
      invalid={value.trim() === ''}
      onValueChange={onChange}
    >
      <Field.Input placeholder={placeholder} />
    </Field.Root>
  );
}
