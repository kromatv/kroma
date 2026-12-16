import { useT } from '@kromatv/ui';
import { Button, Callout, Row, Spacer, Text } from '@kromatv/ui/kit';
import type { RulesDraft } from '#admin/features/network/network-rules-draft.hook';

function SaveNote({ list }: Readonly<{ list: RulesDraft }>) {
  const t = useT();
  if (list.dirty) {
    return (
      <Text variant="meta" color="textMuted">
        {t('network.unsaved')}
      </Text>
    );
  }
  return list.saved ? (
    <Text variant="meta" color="success">
      {t('admin.saved')}
    </Text>
  ) : null;
}

/** Why the last save failed, whether the list holds unsaved edits, and the
 *  buttons that discard or save them. */
export function RulesSaveBar({ list }: Readonly<{ list: RulesDraft }>) {
  const t = useT();
  return (
    <>
      {list.error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{list.error}</Callout.Title>
        </Callout.Root>
      ) : null}
      <Row gap={12} align="center">
        <Spacer />
        <SaveNote list={list} />
        <Button
          variant="ghost"
          label={t('network.discard')}
          disabled={!list.dirty || list.busy}
          onPress={list.discard}
        />
        <Button
          icon="device-floppy"
          label={t('common.save')}
          loading={list.busy}
          disabled={!list.dirty}
          onPress={() => void list.save()}
        />
      </Row>
    </>
  );
}
