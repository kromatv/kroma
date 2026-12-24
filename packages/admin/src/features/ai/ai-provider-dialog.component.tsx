import { DeleteLine } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { ActionRow, Box, Button, Icon, Row, Text } from '@kromatv/ui/kit';
import type { AiDraft } from '#admin/features/ai/ai-config.hook';
import type { ProviderRow } from '#admin/features/ai/ai-config';
import { ProviderFields } from '#admin/features/ai/ai-provider-fields.component';
import type { Probe } from '#admin/features/ai/ai-provider-spec';
import { type ProviderTools, useProviderTools } from '#admin/features/ai/ai-provider-tools.hook';
import { DraftDialog } from '#admin/shared/dialogs/draft-dialog.component';

function ProbeLine({ probe }: Readonly<{ probe: NonNullable<Probe> }>) {
  const tone = probe.ok ? 'success' : 'danger';
  return (
    <Row gap={6}>
      <Icon name={probe.ok ? 'check' : 'x'} size={15} thickness={2.4} color={tone} />
      <Box shrink={1} minW={0}>
        <Text variant="meta" color={tone}>
          {probe.text}
        </Text>
      </Box>
    </Row>
  );
}

interface TryProps {
  tools: ProviderTools;
  onSetDefault: (() => void) | null;
}

function TryActions({ tools, onSetDefault }: Readonly<TryProps>) {
  const t = useT();
  return (
    <Box gap={12}>
      <ActionRow>
        {onSetDefault ? (
          <Button
            variant="glass"
            icon="star"
            label={t('admin.aiSetDefault')}
            onPress={onSetDefault}
          />
        ) : null}
        <Button
          variant="glass"
          icon="plug-connected"
          label={tools.busy === 'test' ? t('admin.aiTesting') : t('admin.aiTest')}
          onPress={tools.test}
          disabled={tools.busy !== 'idle'}
        />
      </ActionRow>
      {tools.probe ? <ProbeLine probe={tools.probe} /> : null}
    </Box>
  );
}

interface ProviderDialogProps {
  row: ProviderRow;
  draft: AiDraft;
  onSave: () => void;
}

/** One provider of the AI settings, in a dialog: its fields, its test, what
 *  makes it the default and, last, what removes it. */
export function ProviderDialog({ row, draft, onSave }: Readonly<ProviderDialogProps>) {
  const t = useT();
  const tools = useProviderTools(row, (patch) => draft.patch(row.key, patch));
  const isDefault = draft.config?.defaultKey === row.key;
  const { changed, busy, saved, error, close } = draft;
  return (
    <DraftDialog
      title={row.name || t('admin.aiUntitledProvider')}
      {...{ changed, busy, saved, error, onSave }}
      onClose={close}
    >
      <ProviderFields form={row} tools={tools} />
      <TryActions
        tools={tools}
        onSetDefault={isDefault ? null : () => draft.makeDefault(row.key)}
      />
      <DeleteLine label={t('admin.aiRemoveProvider')} onPress={() => draft.remove(row.key)} />
    </DraftDialog>
  );
}
