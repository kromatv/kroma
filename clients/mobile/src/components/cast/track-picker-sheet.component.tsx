import { Icon, styles, Text, useStyles } from '@kromatv/ui/kit';

// Audio / subtitle picker for the remote.
//
// Rows come from the receiver's own track list (sent with its heartbeat), so
// only tracks the TV can actually switch to are ever offered.

import type { CastTrack } from '@kromatv/client/cast';

import type { Ref } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { SheetBody, type SheetHandle, SheetModal, SheetTitle } from '#mobile/components/ui';
import { radius, spacing, type } from '#mobile/lib/theme';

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
  const s = useStyles(sDefinition);

  return (
    <SheetModal ref={ref} title={title}>
      <SheetBody>
        <SheetTitle>{title}</SheetTitle>
        {/* Bounded: a long-dubbed film can carry a dozen tracks, so the sheet
              stops short of the full screen; <SheetBody>'s drawer floor covers
              the other end. */}
        <ScrollView style={s.list} bounces={false}>
          {offLabel ? (
            <Row
              label={offLabel}
              selected={activeIndex === undefined}
              onPress={() => onPick(null)}
            />
          ) : null}
          {tracks.map((track) => (
            <Row
              key={track.index}
              label={track.label}
              selected={track.index === activeIndex}
              onPress={() => onPick(track.index)}
            />
          ))}
        </ScrollView>
      </SheetBody>
    </SheetModal>
  );
}

function Row({
  label,
  selected,
  onPress,
}: Readonly<{ label: string; selected: boolean; onPress(): void }>) {
  const s = useStyles(sDefinition);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
    >
      <Text lines={1} style={[s.rowLabel, selected && s.rowLabelActive]}>
        {label}
      </Text>
      {selected ? <Icon name="check" size={20} thickness={2.4} color="accentText" /> : null}
    </Pressable>
  );
}

const sDefinition = styles({
  list: { maxH: 380 },
  row: { row: true, align: 'center', gap: spacing.sm, minH: 52, px: spacing.sm, radius: radius.md },
  rowLabel: { ...type.body, flex: true, color: 'text' },
  rowLabelActive: { color: 'accentText' },
});
