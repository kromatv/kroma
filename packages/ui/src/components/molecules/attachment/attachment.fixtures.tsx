import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import type { IconName } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { Tooltip } from '#ui/components/molecules/tooltip';
import { Dialog } from '#ui/components/organisms/dialog';
import { stillArt } from '#ui/lib/image/sample-art';
import { Attachment } from './attachment.component';

interface Item {
  name: string;
  meta: string;
  media: { name: IconName } | { src: string; alt: string };
}

export const IMAGES = [
  { name: 'workspace.png', meta: 'PNG · 820 KB', src: stillArt(1), alt: 'Workspace' },
  { name: 'desk-reference.jpg', meta: 'JPG · 1.1 MB', src: stillArt(2), alt: 'Desk' },
  { name: 'office-reference.jpg', meta: 'JPG · 940 KB', src: stillArt(3), alt: 'Office' },
];

const FILES: Item[] = [
  { name: 'briefing-notes.pdf', meta: 'PDF · 1.4 MB', media: { name: 'file-text' } },
  {
    name: 'workspace.png',
    meta: 'PNG · 820 KB',
    media: { src: stillArt(1), alt: 'workspace.png' },
  },
  { name: 'customers.csv', meta: 'CSV · 18 KB', media: { name: 'table' } },
  { name: 'renderer.tsx', meta: 'TSX · 12 KB', media: { name: 'file-code' } },
];

function Remove({ name, onPress }: Readonly<{ name: string; onPress?: () => void }>) {
  return (
    <Tooltip label="Remove">
      <IconButton
        icon="x"
        label={`Remove ${name}`}
        variant="ghost"
        diameter={28}
        onPress={onPress}
      />
    </Tooltip>
  );
}

function useList<T extends { name: string }>(start: T[]) {
  const [items, setItems] = useState(start);
  const remove = (name: string) => setItems(items.filter((item) => item.name !== name));
  return { items, remove };
}

export function Images() {
  const { items, remove } = useList(IMAGES);
  return (
    <Attachment.Group label="Images">
      {items.map((image) => (
        <Attachment.Root key={image.name} orientation="vertical">
          <Attachment.Media src={image.src} alt={image.alt} />
          <Attachment.Title>{image.name}</Attachment.Title>
          <Attachment.Subtitle>{image.meta}</Attachment.Subtitle>
          <Attachment.Actions>
            <Remove name={image.name} onPress={() => remove(image.name)} />
          </Attachment.Actions>
          <Attachment.Trigger label={`Open ${image.name}`} href={image.src} />
        </Attachment.Root>
      ))}
    </Attachment.Group>
  );
}

export function Files() {
  const { items, remove } = useList(FILES);
  return (
    <Attachment.Group label="Attachments">
      {items.map((item) => (
        <Attachment.Root key={item.name}>
          <Attachment.Media {...item.media} />
          <Attachment.Title>{item.name}</Attachment.Title>
          <Attachment.Subtitle>{item.meta}</Attachment.Subtitle>
          <Attachment.Actions>
            <Remove name={item.name} onPress={() => remove(item.name)} />
          </Attachment.Actions>
        </Attachment.Root>
      ))}
    </Attachment.Group>
  );
}

export function Preview() {
  const [open, setOpen] = useState(false);
  return (
    <Box>
      <Attachment.Root>
        <Attachment.Media name="file-search" />
        <Attachment.Title>research-summary.pdf</Attachment.Title>
        <Attachment.Subtitle>Open preview dialog</Attachment.Subtitle>
        <Attachment.Actions>
          <Tooltip label="Copy link">
            <IconButton icon="copy" label="Copy link" variant="ghost" diameter={28} />
          </Tooltip>
          <Remove name="research-summary.pdf" />
        </Attachment.Actions>
        <Attachment.Trigger label="Preview research-summary.pdf" onPress={() => setOpen(true)} />
      </Attachment.Root>
      <Dialog.Root open={open} onClose={() => setOpen(false)} title="research-summary.pdf">
        <Text color="textMuted">
          The trigger opens the dialog, while the actions beside it stay focus stops of their own.
        </Text>
      </Dialog.Root>
    </Box>
  );
}
