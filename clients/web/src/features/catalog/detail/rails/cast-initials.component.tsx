import { posterColors } from '@kromatv/core';
import {
  Box,
  color,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { initials } from '#web/features/catalog/detail/rails/initials';
import { wash } from '#web/shared/lib/style/art-styles';

const sDefinition = styles({
  sheen: {
    backgroundImage: `radial-gradient(70% 60% at 50% 22%, ${color('white/20')}, transparent 60%)`,
  },
});

/** What stands in for a portrait that is missing or still loading. */
export function CastInitials({ name }: Readonly<{ name: string }>) {
  const scope = useStyleScope();
  useThemeVersion();
  const s = useStyles(sDefinition);
  const [from, to] = posterColors(name);
  return (
    <Box fill center style={wash(from, to, undefined, scope)}>
      <Box fill style={s.sheen} />
      <Text variant="h1" color="white/90">
        {initials(name)}
      </Text>
    </Box>
  );
}
