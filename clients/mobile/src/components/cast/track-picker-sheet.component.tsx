import { ListRow, styles } from '@kromatv/ui/kit';

import type { CastTrack } from '@kromatv/client/cast';

import type { Ref } from 'react';
import { ScrollView } from 'react-native';
import { PickRow } from '#mobile/components/pick-row.component';
import { SheetBody, type SheetHandle, SheetModal, SheetTitle } from '#mobile/components/ui';

interface TrackPickerSheetProps {
  title: string;
  tracks: CastTrack[];
  activeIndex: number | undefined;
  offLabel?: string;
  onPick: (index: number | null) => void;
  ref?: Ref<SheetHandle>;
}

export function TrackPickerSheet({
  title,
  tracks,
  activeIndex,
  offLabel,
  onPick,
  ref,
}: Readonly<TrackPickerSheetProps>) {
  return (
    <SheetModal ref={ref} title={title}>
      <SheetBody>
        <SheetTitle>{title}</SheetTitle>
        <ScrollView style={s.list} bounces={false}>
          <ListRow.Group>
            {offLabel ? (
              <PickRow
                label={offLabel}
                selected={activeIndex === undefined}
                onPress={() => onPick(null)}
              />
            ) : null}
            {tracks.map((track) => (
              <PickRow
                key={track.index}
                label={track.label}
                selected={track.index === activeIndex}
                onPress={() => onPick(track.index)}
              />
            ))}
          </ListRow.Group>
        </ScrollView>
      </SheetBody>
    </SheetModal>
  );
}

const s = styles({ list: { maxH: 380 } });
