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
  type StyleScope,
  sharedStyle,
  styles,
  Text,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { wash } from '#web/shared/lib/style/art-styles';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

// A CSS transition, not Animated: react-native-web has no native driver, so an
// Animated value here is a rAF loop competing with React for the main thread.
const ZOOM_TRANSITION = {
  transitionProperty: 'transform',
  transitionDuration: `${motion.duration.slow}ms`,
  transitionTimingFunction: `cubic-bezier(${motion.bezier.out.join(', ')})`,
} as const;

const tint = (slug: string, scope: StyleScope) =>
  sharedStyle(`tint:${slug}`, { backgroundImage: genreTint(slug) }, scope);

export interface GenreTileProps {
  genre: GenreCount;
  count: string;
  backdrop: string | null;
}

const s = styles({
  tile: { aspect: 3 / 2, radius: 'xl' },
  frame: { fill: true, overflow: 'hidden', radius: 'xl', borderWidth: 1, border: 'tint/6' },
  art: {
    fill: true,
    ...ZOOM_TRANSITION,
    transform: [{ scale: 1 }],
    'group:hover': { transform: [{ scale: 1.05 }] },
  },
  caption: {
    absolute: true,
    start: 16,
    end: 16,
    bottom: 14,
    '@md': { start: 20, end: 20, bottom: 16 },
  },
  name: { align: 'flex-start', gap: 4, '@md': { row: true, align: 'center', gap: 8 } },
});

export function GenreTile({ genre, count, backdrop }: Readonly<GenreTileProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  const t = useT();
  const [from, to] = genreColors(genre.slug);
  const icon = genreIcon(genre.slug);
  const label = genreLabel(t, findGenre(genre.slug) ?? genre.name);
  return (
    <Focusable style={s.tile} label={label} asChild>
      <RouteLink to="/genres/$id" params={{ id: genreSegment(genre.slug) }}>
        <FocusRing style={[s.frame, wash(from, to, 150, scope)]}>
          <Box style={s.art}>
            <Img
              src={backdrop ? sizedImageUrl(backdrop, 420) : null}
              fit="cover"
              position="50% 25%"
              fill
            />
          </Box>
          <Box fill pointerEvents="none" style={tint(genre.slug, scope)} />
          <Box style={s.caption}>
            <Box style={s.name}>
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
    </Focusable>
  );
}
