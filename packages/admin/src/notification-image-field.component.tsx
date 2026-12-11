import { apiErrorText } from '@kromatv/client';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  color,
  Dialog,
  EmptyState,
  Field,
  Focusable,
  Grid,
  Icon,
  Img,
  InputGroup,
  Spinner,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAdminPlatform } from '#admin/admin-platform';
import { folderName } from '#admin/folder-name';

const sDefinition = styles({
  tile: { minW: 0 },
  thumb: { width: 20, height: 20 },
  art: { width: '100%', aspectRatio: 16 / 9 },
});

const WASH = color('tint/4');

type Pick = (url: string) => void;

type ImageList = Readonly<{ url: string; name: string }>[];

function ImageGrid({ images, onPick }: Readonly<{ images: ImageList; onPick: Pick }>) {
  const s = useStyles(sDefinition);
  const { client } = useAdminHost();
  return (
    <Grid min={140} gap={12}>
      {images.map((image) => (
        <Focusable
          key={image.name}
          style={s.tile}
          label={image.name}
          onPress={() => onPick(image.url)}
        >
          <Img
            src={client.media.artwork.resolve(image.url, 320)}
            alt={image.name}
            radius="sm"
            style={s.art}
            background={WASH}
          />
          <Text variant="meta" color="textDim" lines={1} mt={6}>
            {image.name}
          </Text>
        </Focusable>
      ))}
    </Grid>
  );
}

function ServerImages({ onPick }: Readonly<{ onPick: Pick }>) {
  const t = useT();
  const { client } = useAdminHost();
  const { data, isError } = useQuery({
    queryKey: ['admin', 'notifications', 'images'],
    queryFn: () => client.admin.notifications.images(),
  });
  if (!data) {
    return isError ? (
      <Text variant="meta" color="danger">
        {t('error.serverBody')}
      </Text>
    ) : (
      <Box center py={40}>
        <Spinner />
      </Box>
    );
  }
  if (data.images.length === 0) {
    return (
      <EmptyState.Root icon="photo">
        <EmptyState.Title>{t('admin.notifImageEmpty')}</EmptyState.Title>
        <EmptyState.Hint>{t('admin.notifImageEmptyHint')}</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  return <ImageGrid images={data.images} onPick={onPick} />;
}

function useUpload(onPick: Pick) {
  const t = useT();
  const { client } = useAdminHost();
  const { pickImage } = useAdminPlatform();
  const { busy, error, run } = useAsyncAction();
  const upload = () =>
    void run(
      async () => {
        const file = await pickImage();
        if (file) {
          const { imageUrl } = await client.admin.notifications.uploadImage(file);
          onPick(imageUrl);
        }
      },
      (cause) => apiErrorText(cause, t('error.serverBody')),
    );
  return { busy, error, upload };
}

interface ChooserProps {
  open: boolean;
  onClose: () => void;
  onPick: Pick;
}

function Upload({ onPick }: Readonly<{ onPick: Pick }>) {
  const t = useT();
  const { busy, error, upload } = useUpload(onPick);
  return (
    <Box align="flex-start" gap={8}>
      <Button
        variant="ghost"
        icon="upload"
        label={t('admin.notifUpload')}
        loading={busy}
        onPress={upload}
      />
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
    </Box>
  );
}

function ImageChooser({ open, onClose, onPick }: Readonly<ChooserProps>) {
  const t = useT();
  return (
    <Dialog.Root
      open={open}
      onClose={onClose}
      title={t('admin.notifImagePick')}
      width="xl"
      pad={28}
    >
      <Box gap={16}>
        <Upload onPick={onPick} />
        <ServerImages onPick={onPick} />
      </Box>
    </Dialog.Root>
  );
}

interface ImageFieldProps {
  value: string;
  onChange: (url: string) => void;
}

function ImageThumb({ value, onOpen }: Readonly<{ value: string; onOpen: () => void }>) {
  const s = useStyles(sDefinition);
  const { client } = useAdminHost();
  return (
    <InputGroup.Addon onPress={onOpen}>
      <Img
        src={value ? client.media.artwork.resolve(value, 160) : null}
        alt=""
        radius="xs"
        style={s.thumb}
        background={WASH}
        fallback={<Icon name="photo" size={18} color="textDim" />}
      />
    </InputGroup.Addon>
  );
}

function ImageInput({
  value,
  onChange,
  onOpen,
}: Readonly<ImageFieldProps & { onOpen: () => void }>) {
  const t = useT();
  return (
    <InputGroup.Root label={t('admin.notifFieldImage')}>
      <ImageThumb value={value} onOpen={onOpen} />
      <InputGroup.Input
        readOnly
        value={folderName(value)}
        placeholder={t('admin.notifImagePick')}
      />
      <InputGroup.Addon align="inline-end">
        {value ? (
          <InputGroup.IconButton icon="x" label={t('common.delete')} onPress={() => onChange('')} />
        ) : null}
        <InputGroup.Button label={t('admin.notifImageChoose')} onPress={onOpen} />
      </InputGroup.Addon>
    </InputGroup.Root>
  );
}

/** A notification's picture: the one chosen, and a chooser that offers the
 *  server's earlier pictures or one uploaded from the device. */
export function NotificationImageField({ value, onChange }: Readonly<ImageFieldProps>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const pick = (url: string) => {
    onChange(url);
    setOpen(false);
  };
  return (
    <Field.Root label={t('admin.notifFieldImage')} minW={0}>
      <ImageInput value={value} onChange={onChange} onOpen={() => setOpen(true)} />
      <ImageChooser open={open} onClose={() => setOpen(false)} onPick={pick} />
    </Field.Root>
  );
}
