import type { ArtKind, ArtRole } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Cropper, Dialog, SegmentGroup, styles } from '@kromatv/ui/kit';
import { Fragment, useState } from 'react';

import {
  ArtworkFramingPanel,
  artworkFramingBand,
  frameShapeOf,
} from '#web/features/catalog/artwork/artwork-framing-panel.component';
import { ArtworkOffers } from '#web/features/catalog/artwork/artwork-offers.component';
import { ArtworkSlot, type PickFile } from '#web/features/catalog/artwork/artwork-slot.component';
import { useArtOffers } from '#web/features/catalog/artwork/use-art-offers.hook';
import { useArtworkFraming } from '#web/features/catalog/artwork/use-artwork-framing.hook';
import { type Slots, useChosenArt } from '#web/features/catalog/artwork/use-chosen-art.hook';
import { TitleDialogFailure } from '#web/features/catalog/title-info/title-dialog-failure.component';
import { TitleDialogHeading } from '#web/features/catalog/title-info/title-dialog-heading.component';
import type { DialogProps } from '#web/shared/ui/dialog/dialog-on-demand';

const s = styles({ roles: { mt: 8 } });

const ROLES: Readonly<Record<ArtKind, readonly ArtRole[]>> = {
  item: ['poster', 'backdrop', 'logo'],
  show: ['poster', 'backdrop', 'logo', 'banner'],
  season: ['poster', 'banner'],
};

export type ArtworkProps = Readonly<{
  kind: ArtKind;
  id: string;
  title: string;
  roles?: readonly ArtRole[];
}>;

const pickFor =
  (slots: Slots, frame: PickFile): PickFile =>
  (role, file) => {
    if (frameShapeOf(role)) {
      frame(role, file);
    } else {
      slots.upload(role, file);
    }
  };

function RoleSwitch({
  roles,
  value,
  onValueChange,
}: Readonly<{
  roles: readonly ArtRole[];
  value: ArtRole;
  onValueChange: (role: ArtRole) => void;
}>) {
  const t = useT();
  return (
    <SegmentGroup.Root<ArtRole>
      label={t('artwork.title')}
      size="sm"
      value={value}
      onValueChange={onValueChange}
      style={s.roles}
    >
      {roles.map((role) => (
        <SegmentGroup.Item key={role} value={role}>
          <SegmentGroup.Label>{t(`artwork.${role}`)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

type PicturesProps = Pick<ArtworkProps, 'kind' | 'id'> &
  Readonly<{ role: ArtRole; slots: Slots; onPick: PickFile }>;

function Pictures({ kind, id, role, slots, onPick }: PicturesProps) {
  const choices = useArtOffers(kind, id);
  return (
    <Fragment key={role}>
      <ArtworkSlot role={role} slots={slots} onPick={onPick} />
      {role === 'banner' ? null : <ArtworkOffers role={role} choices={choices} slots={slots} />}
    </Fragment>
  );
}

type Framing = ReturnType<typeof useArtworkFraming>;

type Steps = ArtworkProps & Readonly<{ step: Framing; onClose: () => void }>;

function ArtworkSteps({ step, onClose, kind, id, title, roles = ROLES[kind] }: Steps) {
  const t = useT();
  const slots = useChosenArt(kind, id);
  const [role, setRole] = useState<ArtRole>(roles[0] ?? 'poster');
  const { framing, begin, end } = step;
  const keep = (picture: Blob) => {
    slots.upload(role, picture);
    end();
  };
  return (
    <Dialog.Root open title={title} width="xl" fullHeight onClose={onClose}>
      <Dialog.Header>
        <TitleDialogHeading overline={t('artwork.title')} title={title} onClose={onClose} />
        {framing || roles.length < 2 ? null : (
          <RoleSwitch roles={roles} value={role} onValueChange={setRole} />
        )}
        <TitleDialogFailure text={slots.error} />
      </Dialog.Header>
      <Dialog.Panel>
        {framing ? (
          <ArtworkFramingPanel role={framing.role} />
        ) : (
          <Pictures kind={kind} id={id} role={role} slots={slots} onPick={pickFor(slots, begin)} />
        )}
      </Dialog.Panel>
      {framing ? artworkFramingBand({ framing, onCancel: end, onFramed: keep }) : null}
    </Dialog.Root>
  );
}

export function ArtworkPanel({ call, ...props }: DialogProps<ArtworkProps>) {
  const step = useArtworkFraming();
  return (
    <Cropper.Root
      src={step.framing?.src ?? null}
      aspect={step.framing ? frameShapeOf(step.framing.role)?.aspect : undefined}
      value={step.transform}
      onValueChange={step.setTransform}
    >
      <ArtworkSteps {...props} step={step} onClose={() => call.end()} />
    </Cropper.Root>
  );
}
