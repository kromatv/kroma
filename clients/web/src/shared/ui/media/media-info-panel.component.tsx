import { ItemId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Dialog, IconButton, Row, Text } from '@kromatv/ui/kit';
import type { DialogProps } from '#web/shared/ui/dialog/dialog-on-demand';
import { TitleFiles } from '#web/shared/ui/media/title-files.component';

export interface MediaInfoProps {
  id: string;
  title: string;
}

export function MediaInfoPanel({ call, id, title }: DialogProps<MediaInfoProps>) {
  const t = useT();
  const close = () => call.end();
  return (
    <Dialog.Root open title={title} width="lg" onClose={close}>
      <Dialog.Header>
        <Row between align="flex-start" gap={16}>
          <Box shrink={1} minW={0}>
            <Text variant="overline" color="white/40">
              {t('mediaInfo.title')}
            </Text>
            <Text variant="title" mt={4} lines={1}>
              {title}
            </Text>
          </Box>
          <IconButton control="sm" icon="x" label={t('common.close')} onPress={close} />
        </Row>
      </Dialog.Header>
      <Dialog.Panel>
        <TitleFiles id={ItemId.parse(id)} />
      </Dialog.Panel>
    </Dialog.Root>
  );
}
