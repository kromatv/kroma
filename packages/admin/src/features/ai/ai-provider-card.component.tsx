import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Focusable,
  Icon,
  Row,
  Surface,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import type { AiDraft } from '#admin/features/ai/ai-config.hook';
import type { ProviderRow } from '#admin/features/ai/ai-config';
import { ProviderBody } from '#admin/features/ai/ai-provider-fields.component';
import { hostOf, type Probe } from '#admin/features/ai/ai-provider-spec';
import { useProviderTools } from '#admin/features/ai/ai-provider-tools.hook';

const sDefinition = styles({
  header: { row: true, align: 'center', gap: 12, px: 20, py: 16 },
});

interface HeaderProps {
  row: ProviderRow;
  isDefault: boolean;
  expanded: boolean;
  probe: Probe;
  onToggle: () => void;
}

function ProviderSummary({ row, isDefault }: Readonly<{ row: ProviderRow; isDefault: boolean }>) {
  const t = useT();
  const host = hostOf(row);
  return (
    <Box flex minW={0}>
      <Row gap={8}>
        <Box shrink={1} minW={0}>
          <Text variant="label" lines={1}>
            {row.name || t('admin.aiUntitledProvider')}
          </Text>
        </Box>
        <Badge tone="neutral">{row.provider}</Badge>
        {isDefault ? <Badge tone="warning">{t('admin.aiDefault')}</Badge> : null}
      </Row>
      <Text variant="meta" color="textDim" lines={1} mt={2}>
        {[row.model || '-', host].filter(Boolean).join(' · ')}
      </Text>
    </Box>
  );
}

function ProviderHeader({ row, isDefault, expanded, probe, onToggle }: Readonly<HeaderProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Focusable
      style={s.header}
      label={row.name || t('admin.aiUntitledProvider')}
      expanded={expanded}
      onPress={onToggle}
    >
      <Box w={10} h={10} shrink={0} radius="circle" bg={isDefault ? 'accent' : 'tint/18'} />
      <ProviderSummary row={row} isDefault={isDefault} />
      {probe ? (
        <Box w={8} h={8} shrink={0} radius="circle" bg={probe.ok ? 'success' : 'danger'} />
      ) : null}
      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color="textDim" />
    </Focusable>
  );
}

/** One provider of the AI settings, closed to a line that names it, its kind
 *  and its model, and opened to its fields. */
export function ProviderCard({ row, draft }: Readonly<{ row: ProviderRow; draft: AiDraft }>) {
  const tools = useProviderTools(row, (patch) => draft.patch(row.key, patch));
  const isDefault = draft.config?.defaultKey === row.key;
  const expanded = draft.expanded === row.key;
  return (
    <Surface members elevated radius="xl" border="border">
      <ProviderHeader
        row={row}
        isDefault={isDefault}
        expanded={expanded}
        probe={tools.probe}
        onToggle={() => draft.toggle(row.key)}
      />
      {expanded ? (
        <ProviderBody
          form={row}
          tools={tools}
          isDefault={isDefault}
          onSetDefault={() => draft.makeDefault(row.key)}
          onRemove={() => draft.remove(row.key)}
        />
      ) : null}
    </Surface>
  );
}
