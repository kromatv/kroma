import type { SettingRow } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { CopyButton, Row, Switch, Text } from '@kromatv/ui/kit';
import { ActionControl } from './action-control.component';
import { EditableText } from './editable-text.component';
import { SecretInput } from './secret-input.component';
import { SettingSelect } from './setting-select.component';

// An object would otherwise stringify to "[object Object]".
function asText(v: unknown): string {
  if (v == null) {
    return '';
  }
  if (typeof v === 'string') {
    return v;
  }
  if (typeof v === 'number' || typeof v === 'boolean') {
    return String(v);
  }
  return JSON.stringify(v);
}

function ReadOnlyValue({ label, value }: Readonly<{ label: string; value: string }>) {
  const t = useT();
  return (
    <Row gap={4}>
      <Text variant="meta" color="text/60" shrink={1} minW={0} selectable>
        {value}
      </Text>
      {value ? <CopyButton value={value} iconOnly label={`${t('common.copy')}: ${label}`} /> : null}
    </Row>
  );
}

export function Control({
  row,
  onChange,
}: Readonly<{ row: SettingRow; onChange: (v: unknown) => void }>) {
  if (row.kind === 'toggle') {
    return <Switch checked={Boolean(row.value)} onCheckedChange={onChange} label={row.label} />;
  }
  if (row.kind === 'select') {
    return (
      <SettingSelect
        label={row.label}
        value={asText(row.value)}
        options={row.options ?? []}
        labels={row.optionLabels}
        names={row.names}
        onChange={onChange}
      />
    );
  }
  if (row.kind === 'text') {
    return <EditableText label={row.label} value={asText(row.value)} onCommit={onChange} />;
  }
  if (row.kind === 'secret' || row.kind === 'password') {
    return (
      <SecretInput
        configured={Boolean(row.configured)}
        masked={row.kind === 'password'}
        onCommit={onChange}
      />
    );
  }
  if (row.kind === 'action') {
    return <ActionControl actionKey={row.key} />;
  }
  return <ReadOnlyValue label={row.label} value={asText(row.value)} />;
}
