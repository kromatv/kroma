import { useT } from '@kromatv/module-sdk';
import { Button, Dialog, Field, IconButton, Row, Select, styles, Text } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { createCallable } from 'react-call';
import type { NamingFieldKey } from './naming-fields';
import { TOKEN_CATALOGS } from './naming-token-catalog';
import { PresetTiles, TokenTiles } from './naming-token-tiles.component';
import { type PatternEntry, usePatternEditor } from './use-pattern-editor.hook';

const s = styles({ pattern: { font: 'mono' } });

const SEPARATORS = [
  { value: ' ', labelKey: 'naming.sepSpace' },
  { value: '.', labelKey: 'naming.sepPeriod' },
  { value: '_', labelKey: 'naming.sepUnderscore' },
  { value: '-', labelKey: 'naming.sepDash' },
] as const;

interface NamingTokenModalProps {
  fieldKey: NamingFieldKey;
  fieldLabel: string;
  value: string;
  onChange: (pattern: string) => void;
}

/** Edits one naming pattern beside the tokens it may hold. Each edit reaches
 *  `onChange` at once, so closing it is never a cancel. */
export const NamingTokenModal = createCallable<Readonly<NamingTokenModalProps>>(
  ({ call, fieldKey, fieldLabel, value, onChange }) => {
    const t = useT();
    const { pattern, entry, write, replace, insert } = usePatternEditor(value, onChange);
    const [separator, setSeparator] = useState(' ');
    const { presets, groups } = TOKEN_CATALOGS[fieldKey];
    const close = () => call.end();

    return (
      <Dialog.Root open title={t('naming.tokensTitle')} width="xl" pad={24} onClose={close}>
        <Dialog.Header>
          <Heading fieldLabel={fieldLabel} onClose={close} />
        </Dialog.Header>
        <Dialog.Panel>
          <SeparatorPicker value={separator} onValueChange={setSeparator} />
          <PresetTiles presets={presets.map((parts) => parts.join(separator))} onPick={replace} />
          {groups.map((group) => (
            <TokenTiles key={group.titleKey} group={group} separator={separator} onPick={insert} />
          ))}
        </Dialog.Panel>
        <Dialog.Footer>
          <PatternBar entry={entry} label={fieldLabel} value={pattern} onValueChange={write}>
            <Button variant="glass" size="sm" label={t('common.close')} onPress={close} />
          </PatternBar>
        </Dialog.Footer>
      </Dialog.Root>
    );
  },
);

interface PatternBarProps {
  entry: PatternEntry;
  label: string;
  value: string;
  onValueChange: (pattern: string) => void;
  children: ReactNode;
}

function PatternBar({ entry, children, ...field }: Readonly<PatternBarProps>) {
  return (
    <Row gap={12}>
      <Field.Root {...field} hideLabel size="sm" flex>
        <Field.Input {...entry} textStyle={s.pattern} />
      </Field.Root>
      {children}
    </Row>
  );
}

function Heading({ fieldLabel, onClose }: Readonly<{ fieldLabel: string; onClose: () => void }>) {
  const t = useT();
  return (
    <Row between gap={12}>
      <Row gap={6} shrink={1} minW={0}>
        <Text variant="title">{t('naming.tokensTitle')}</Text>
        <Text variant="title" color="textDim" lines={1}>
          · {fieldLabel}
        </Text>
      </Row>
      <IconButton variant="ghost" icon="x" label={t('common.close')} onPress={onClose} />
    </Row>
  );
}

function SeparatorPicker({
  value,
  onValueChange,
}: Readonly<{ value: string; onValueChange: (separator: string) => void }>) {
  const t = useT();
  return (
    <Row gap={8}>
      <Text variant="meta" color="textDim">
        {t('naming.separator')}
      </Text>
      <Select.Root label={t('naming.separator')} value={value} onValueChange={onValueChange}>
        <Select.Trigger />
        {SEPARATORS.map((separator) => (
          <Select.Item key={separator.value} value={separator.value}>
            {t(separator.labelKey)}
          </Select.Item>
        ))}
      </Select.Root>
    </Row>
  );
}
