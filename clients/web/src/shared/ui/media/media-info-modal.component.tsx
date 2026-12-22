import { ItemId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Dialog, IconButton, Row, Text } from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import { TitleFiles } from '#web/shared/ui/media/title-files.component';

/** The dialog that lists the files behind a title and what is in them:
 *  `await MediaInfoModal.call({ id, title })` resolves once it is closed. */
export const MediaInfoModal = createCallable<{ id: string; title: string }>(
  ({ call, id, title }) => {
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
  },
);
