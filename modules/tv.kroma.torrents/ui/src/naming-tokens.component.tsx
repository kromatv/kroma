import { useT } from '@kromatv/module-sdk';
import { Box, Button, Dialog, IconButton, Row, Select, Text } from '@kromatv/ui/kit';
import { type CSSProperties, type ReactNode, type RefObject, useState } from 'react';
import { createCallable } from 'react-call';
import type { NamingFieldKey } from './naming-fields';
import { TOKEN_CATALOGS } from './naming-token-catalog';
import { PresetTiles, TokenTiles } from './naming-token-tiles.component';
import { usePatternEditor } from './use-pattern-editor.hook';

const FIELD: CSSProperties = {
  flex: 1,
  minWidth: 0,
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--kroma-border-strong)',
  background: 'var(--kroma-surface-2)',
  padding: '9px 14px',
  font: 'var(--type-meta)',
  fontFamily: 'var(--font-mono)',
  color: 'var(--kroma-text)',
  transition: 'border-color var(--dur-fast) var(--ease-out)',
};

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
    const { pattern, field, write, insert } = usePatternEditor(value, onChange);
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
          <PresetTiles presets={presets.map((parts) => parts.join(separator))} onPick={write} />
          {groups.map((group) => (
            <TokenTiles key={group.titleKey} group={group} separator={separator} onPick={insert} />
          ))}
        </Dialog.Panel>
        <Dialog.Footer>
          <PatternBar ref={field} label={fieldLabel} value={pattern} onValueChange={write}>
            <Button variant="glass" size="sm" label={t('common.close')} onPress={close} />
          </PatternBar>
        </Dialog.Footer>
      </Dialog.Root>
    );
  },
);

interface PatternBarProps {
  ref: RefObject<HTMLInputElement | null>;
  label: string;
  value: string;
  onValueChange: (pattern: string) => void;
  children: ReactNode;
}

function PatternBar({ ref, label, value, onValueChange, children }: Readonly<PatternBarProps>) {
  return (
    <Row gap={12}>
      <input
        ref={ref}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        aria-label={label}
        style={FIELD}
      />
      <Box shrink={0}>{children}</Box>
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
