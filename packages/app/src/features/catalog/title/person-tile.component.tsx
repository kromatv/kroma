import { type BilledPerson, sizedImageUrl } from '@kromatv/core';
import { Box, Focusable, styles, useHover } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const s = styles({ hit: { w: '100%' } });

/** The address of somebody's photo drawn `width` across, or null without one. */
export function useFace(): (
  person: Pick<Partial<BilledPerson>, 'profileUrl'>,
  width: number,
) => string | null {
  const { imageUrl } = useAppPlatform();
  return ({ profileUrl }, width) =>
    profileUrl ? sizedImageUrl(imageUrl(profileUrl), Math.round(width)) : null;
}

type Credited = Pick<BilledPerson, 'name'> & Partial<BilledPerson>;

interface PersonTileProps {
  person: Credited;
  style?: StyleProp<ViewStyle>;
  children: (hovered: boolean) => ReactNode;
}

/** Somebody credited on a title as one stop: a link to their own page. */
export function PersonTile({ person, style, children }: Readonly<PersonTileProps>) {
  const { PersonLink, openPerson } = useAppPlatform();
  const { hovered, hoverProps } = useHover();
  const { name, tmdbId, role } = person;

  return (
    <Box {...hoverProps} style={style}>
      <Focusable
        label={[name, role].filter(Boolean).join(', ')}
        onPress={() => openPerson({ name, tmdbId })}
        style={s.hit}
        asChild
      >
        <PersonLink name={name} tmdbId={tmdbId}>
          {children(hovered)}
        </PersonLink>
      </Focusable>
    </Box>
  );
}
