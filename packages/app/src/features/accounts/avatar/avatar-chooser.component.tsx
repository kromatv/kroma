import { type AccountAvatar, movingAvatar } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Avatar, Box, Button, Dialog, Text } from '@kromatv/ui/kit';
import { useMutation } from '@tanstack/react-query';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { AvatarShelves } from './avatar-shelves.component';
import { useAvatarChoice } from './use-avatar-choice.hook';

const PREVIEW = 112;

/** Whose picture is being chosen. */
interface Wearer {
  name: string;
  /** What the colours of its initials come from. Defaults to the name. */
  seed?: string;
  avatarUrl?: string | null;
}

export interface AvatarChooserProps {
  wearer: Wearer;
  /** Keeps the avatar chosen. The dialog waits for it, and says when it fails. */
  onChoose: (avatar: AccountAvatar) => Promise<void> | void;
  /** Picks a photo of the person's own in place of an avatar. Left out, only
   *  the avatars are offered. */
  onOwnPhoto?: () => void;
  onClose: () => void;
}

interface PreviewProps extends Pick<AvatarChooserProps, 'wearer' | 'onOwnPhoto'> {
  chosen: AccountAvatar | undefined;
}

function Preview({ wearer, chosen, onOwnPhoto }: Readonly<PreviewProps>) {
  const t = useT();
  const { imageUrl } = useAppPlatform();
  const path = chosen?.url ?? wearer.avatarUrl;
  const src = path ? imageUrl(path) : null;
  return (
    <Box row align="center" gap={20}>
      <Avatar
        name={wearer.name}
        seed={wearer.seed}
        src={src}
        motion={movingAvatar(src)}
        playing
        size={PREVIEW}
      />
      <Box flex align="flex-start" gap={12}>
        <Text variant="heading">{t('auth.chooseAvatar')}</Text>
        {onOwnPhoto ? (
          <Button
            variant="glass"
            size="sm"
            icon="camera"
            label={t('account.avatarOwnPhoto')}
            onPress={onOwnPhoto}
          />
        ) : null}
      </Box>
    </Box>
  );
}

type KeepProps = Pick<AvatarChooserProps, 'onChoose' | 'onClose'> & {
  /** The avatar to keep, once another one than the worn is picked. */
  picked: AccountAvatar | undefined;
};

function Keep({ picked, onChoose, onClose }: Readonly<KeepProps>) {
  const t = useT();
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async (avatar: AccountAvatar) => onChoose(avatar),
    onSuccess: onClose,
  });
  return (
    <>
      {isError ? (
        <Text variant="meta" color="danger" mb={12}>
          {t('account.saveFailed')}
        </Text>
      ) : null}
      <Dialog.Actions
        onCancel={onClose}
        cancelLabel={t('common.cancel')}
        onConfirm={() => picked && mutate(picked)}
        confirmLabel={t('common.save')}
        busy={isPending}
        disabled={!picked}
      />
    </>
  );
}

/** Where a person picks who they are on the server: the avatars, row by row,
 *  the chosen one moving large over them, and the way to a photo of their own
 *  where they may wear one. */
export function AvatarChooser(props: Readonly<AvatarChooserProps>) {
  const { wearer, onChoose, onOwnPhoto, onClose } = props;
  const t = useT();
  const { chosen, changed, ...shelves } = useAvatarChoice(wearer.avatarUrl ?? null);
  return (
    <Dialog.Root
      open
      onClose={onClose}
      title={t('auth.chooseAvatar')}
      titleHidden
      width="md"
      fullHeight
    >
      <Dialog.Header>
        <Preview wearer={wearer} chosen={chosen} onOwnPhoto={onOwnPhoto} />
      </Dialog.Header>
      <Dialog.Panel>
        <AvatarShelves {...shelves} />
      </Dialog.Panel>
      <Dialog.Footer>
        <Keep picked={changed ? chosen : undefined} onChoose={onChoose} onClose={onClose} />
      </Dialog.Footer>
    </Dialog.Root>
  );
}
