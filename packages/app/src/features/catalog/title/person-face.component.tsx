import { type BilledPerson, creditWords, posterColors } from '@kromatv/core';
import { Avatar, Box, FocusRing, styles, Text, tintGradient } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import { useFace } from './person-tile.component';

const s = styles({
  face: { radius: 'circle', shrink: 0 },
  names: { gap: 2 },
  start: { textAlign: 'auto' },
  center: { textAlign: 'center' },
});

interface PersonFaceProps {
  person: Pick<BilledPerson, 'name'> & Partial<BilledPerson>;
  size: number;
  hovered: boolean;
}

/** The round portrait of somebody credited on a title, or their initials without a photo. */
export function PersonFace({ person, size, hovered }: Readonly<PersonFaceProps>) {
  const src = useFace()(person, size);

  return (
    <FocusRing lit={hovered} style={s.face}>
      <Avatar
        name={person.name}
        src={src}
        size={size}
        gradient={tintGradient(posterColors(person.name))}
        circle
      />
    </FocusRing>
  );
}

interface PersonNamesProps {
  person: BilledPerson;
  /** Beside the portrait at the start, or centered under it. */
  align: 'start' | 'center';
  style?: StyleProp<ViewStyle>;
}

/** Who somebody is on a title: the part and who plays it, or the name and the job. */
export function PersonNames({ person, align, style }: Readonly<PersonNamesProps>) {
  const { first, second } = creditWords(person);

  return (
    <Box style={[s.names, style]}>
      <Text variant="label" lines={2} style={s[align]}>
        {first}
      </Text>
      {second ? (
        <Text variant="meta" color="textMuted" lines={2} style={s[align]}>
          {second}
        </Text>
      ) : null}
    </Box>
  );
}
