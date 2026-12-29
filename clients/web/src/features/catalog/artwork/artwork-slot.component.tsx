import type { ArtRole, ChosenArt } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Button, Icon, Row, Skeleton, styles, Text, useBreakpoint } from '@kromatv/ui/kit';
import { useState } from 'react';

import { ArtLinkForm } from '#web/features/catalog/artwork/art-link-form.component';
import { ART_SHAPE } from '#web/features/catalog/artwork/art-shape';
import { ArtUploadButton } from '#web/features/catalog/artwork/art-upload-button.component';
import { ArtworkPicture } from '#web/features/catalog/artwork/artwork-picture.component';
import type { Slots } from '#web/features/catalog/artwork/use-chosen-art.hook';

const s = styles({
  picture: { shrink: 0, maxW: '100%', radius: 'md', overflow: 'hidden', bg: 'tint/6' },
  side: { grow: 1, shrink: 1, basis: 168, minW: 0 },
  actions: { gap: 12, maxW: 344 },
  action: { grow: 1 },
});

/** What is done with a picture picked from the computer. */
export type PickFile = (role: ArtRole, file: File) => void;

type SlotProps = Readonly<{ role: ArtRole; slots: Slots; onPick: PickFile }>;

const NO_PICTURE = (
  <Box fill center>
    <Icon name="photo" size={28} color="textDim" />
  </Box>
);

const shownIn = (chosen: ChosenArt | undefined, role: ArtRole) =>
  chosen?.shown?.[role] ?? chosen?.[role] ?? null;

function PictureInPlace({ role, slots }: Omit<SlotProps, 'onPick'>) {
  const { aspect, shown } = ART_SHAPE[role];
  const acrossPhone = useBreakpoint() === 'base' && aspect > 1;
  return (
    <Box w={acrossPhone ? '100%' : shown} aspect={aspect} style={s.picture}>
      <ArtworkPicture
        role={role}
        url={shownIn(slots.chosen, role)}
        fallback={slots.chosen ? NO_PICTURE : null}
      />
    </Box>
  );
}

function WhereFrom({ role, slots }: Omit<SlotProps, 'onPick'>) {
  const t = useT();
  const { chosen } = slots;
  if (!chosen) {
    return <Skeleton shape="text" variant="meta" lines={2} />;
  }
  const from = chosen[role] ? 'chosen' : 'automatic';
  const state = shownIn(chosen, role) ? from : 'none';
  return (
    <Box gap={4}>
      <Text variant="label">{t(`artwork.${state}`)}</Text>
      <Text variant="meta" color="textDim">
        {t(role === 'banner' ? 'artwork.bannerHint' : `artwork.${state}Hint`)}
      </Text>
    </Box>
  );
}

function useSlotLink({ role, slots }: Omit<SlotProps, 'onPick'>) {
  const [linking, setLinking] = useState(false);
  const link = (url: string) => {
    void slots.link(role, url).then((kept) => {
      if (kept) {
        setLinking(false);
      }
    });
  };
  return { linking, link, toggle: () => setLinking(!linking) };
}

function Restore({ role, slots }: Omit<SlotProps, 'onPick'>) {
  const t = useT();
  if (!slots.chosen?.[role]) {
    return null;
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      icon="refresh"
      label={t('artwork.reset')}
      disabled={slots.busy !== null}
      onPress={() => slots.reset(role)}
      style={s.action}
    />
  );
}

function SlotActions({ role, slots, onPick }: SlotProps) {
  const t = useT();
  const { linking, link, toggle } = useSlotLink({ role, slots });
  const locked = slots.busy !== null;
  const sending = slots.busy === role && slots.picking === null;
  return (
    <Box style={s.actions}>
      <Row gap={8} wrap>
        <ArtUploadButton
          loading={sending}
          disabled={locked && !sending}
          onFile={(file) => onPick(role, file)}
          style={s.action}
        />
        <Button
          variant="glass"
          size="sm"
          icon="link"
          label={t('artwork.fromLink')}
          disabled={locked}
          onPress={toggle}
          style={s.action}
        />
        <Restore role={role} slots={slots} />
      </Row>
      {linking ? <ArtLinkForm busy={sending} disabled={locked} onLink={link} /> : null}
    </Box>
  );
}

/** The picture a title shows for `role`, whether someone chose it, and the ways
 * to put another one there or to go back to the automatic one. */
export function ArtworkSlot({ role, slots, onPick }: SlotProps) {
  return (
    <Row gap={20} wrap align="center">
      <PictureInPlace role={role} slots={slots} />
      <Box gap={12} style={s.side}>
        <WhereFrom role={role} slots={slots} />
        <SlotActions role={role} slots={slots} onPick={onPick} />
      </Box>
    </Row>
  );
}
