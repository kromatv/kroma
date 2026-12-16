import {
  findGenre,
  genreColors,
  genreLabel,
  genreSegment,
  genreTint,
  sizedImageUrl,
  type GenreCount,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  FocusRing,
  genreIcon,
  Icon,
  Img,
  motion,
  type StyleDecl,
  type StyleScope,
  sharedStyle,
  styles,
  svFor,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { View, type ViewStyle } from 'react-native';

import { wash } from '#web/shared/lib/style/art-styles';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const genreTile = svFor<{ root: StyleDecl; frame: StyleDecl; art: StyleDecl }>()({
  slots: {
    root: { aspect: 3 / 2, radius: 'xl' },
    frame: { fill: true, overflow: 'hidden', radius: 'xl', borderWidth: 1, border: 'tint/6' },
    art: { fill: true },
  },
});

const ZOOM = 1.05;

// A CSS transition, not Animated: react-native-web has no native driver, so an
// Animated value here is a rAF loop competing with React for the main thread.
const ZOOM_TRANSITION = {
  transitionProperty: 'transform',
  transitionDuration: `${motion.duration.slow}ms`,
  transitionTimingFunction: `cubic-bezier(${motion.bezier.out.join(', ')})`,
} as const;

const tint = (slug: string, scope: StyleScope) =>
  sharedStyle(`tint:${slug}`, { backgroundImage: genreTint(slug) }, scope);

const artDefinition = styles({
  still: { ...ZOOM_TRANSITION, transform: [{ scale: 1 }] },
  zoomed: { ...ZOOM_TRANSITION, transform: [{ scale: ZOOM }] },
});

export interface GenreTileProps {
  genre: GenreCount;
  count: string;
  backdrop: string | null;
}

export function GenreTile({ genre, count, backdrop }: Readonly<GenreTileProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  const t = useT();
  const [from, to] = genreColors(genre.slug);
  const icon = genreIcon(genre.slug);
  const label = genreLabel(t, findGenre(genre.slug) ?? genre.name);
  return (
    <Focusable sv={genreTile} label={label} asChild>
      {({ hovered, slots }) => (
        <RouteLink to="/genres/$id" params={{ id: genreSegment(genre.slug) }}>
          <FocusRing style={[slots.frame, wash(from, to, 150, scope)]}>
            <Art src={backdrop} hovered={hovered} style={slots.art} />
            <Box fill pointerEvents="none" style={tint(genre.slug, scope)} />
            <Box
              absolute
              start={{ base: 16, md: 20 }}
              end={{ base: 16, md: 20 }}
              bottom={{ base: 14, md: 16 }}
            >
              <Box
                row={{ base: false, md: true }}
                align={{ base: 'flex-start', md: 'center' }}
                gap={{ base: 4, md: 8 }}
              >
                {icon ? <Icon name={icon} size={18} color="white" /> : null}
                <Text variant="cardTitle" color="white">
                  {label}
                </Text>
              </Box>
              <Text variant="meta" color="white/70" mt={2}>
                {count}
              </Text>
            </Box>
          </FocusRing>
        </RouteLink>
      )}
    </Focusable>
  );
}

function Art({
  src,
  hovered,
  style,
}: Readonly<{ src: string | null; hovered: boolean; style: ViewStyle }>) {
  const art = useStyles(artDefinition);

  return (
    <View style={[style, hovered ? art.zoomed : art.still]}>
      <Img src={src ? sizedImageUrl(src, 420) : null} fit="cover" position="50% 25%" fill />
    </View>
  );
}
