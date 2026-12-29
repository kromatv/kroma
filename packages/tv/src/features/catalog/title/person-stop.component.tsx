import { type BilledPerson, creditWords, posterColors } from '@kromatv/core';
import {
  Avatar,
  Box,
  type BoxProps,
  Focusable,
  type FocusableProps,
  Text,
  tintGradient,
} from '@kromatv/ui/kit';
import { useClient, useNav } from '#tv/shared/navigation/router';

interface PersonStopProps extends Omit<FocusableProps, 'label' | 'onPress'> {
  person: BilledPerson;
}

/** Somebody credited on a title as one stop of the remote, which leads to their own page. */
export function PersonStop({ person, ...stop }: Readonly<PersonStopProps>) {
  const { go } = useNav();
  const { first, second } = creditWords(person);

  return (
    <Focusable
      label={[first, second].filter(Boolean).join(', ')}
      onPress={() => go('person', { name: person.name })}
      {...stop}
    />
  );
}

interface PersonFaceProps {
  person: Pick<BilledPerson, 'name'> & Partial<BilledPerson>;
  size: number;
}

/** The round portrait of somebody credited on a title, or their initials without a photo. */
export function PersonFace({ person, size }: Readonly<PersonFaceProps>) {
  const { artwork } = useClient().media;
  const { name, profileUrl } = person;

  return (
    <Avatar
      name={name}
      src={artwork.resolve(profileUrl, size)}
      size={size}
      gradient={tintGradient(posterColors(name))}
      circle
    />
  );
}

/** Who somebody is on a title, on two lines of the same height whether both are known or not. */
export function PersonWords({
  person,
  style,
}: Readonly<{ person: BilledPerson } & Pick<BoxProps, 'style'>>) {
  const { first, second } = creditWords(person);

  return (
    <Box style={style}>
      <Text variant="labelTv" lines={1}>
        {first}
      </Text>
      <Text variant="metaTv" color="textMuted" lines={1}>
        {second || ' '}
      </Text>
    </Box>
  );
}
