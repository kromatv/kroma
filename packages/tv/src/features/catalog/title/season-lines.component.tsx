import type { Season } from '@kromatv/client/media';
import { episodeTally, seasonLabel } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Focusable, styles, Text } from '@kromatv/ui/kit';

const s = styles({
  line: { justify: 'center', h: '100%', px: 20, radius: 'xl' },
  shown: { bg: 'surface2' },
  head: { row: true, align: 'flex-end', gap: 16, h: '100%', px: 20, pb: 14 },
});

interface SeasonLineProps {
  season: Season;
  /** Whether its episodes are the ones on screen. */
  shown: boolean;
  onReach: (season: Season) => void;
}

/** A season to go to, on a line: the list beside it shows its episodes as the remote comes to it. */
export function SeasonLine({ season, shown, onReach }: Readonly<SeasonLineProps>) {
  const label = seasonLabel(useT(), season);

  return (
    <Focusable
      label={label}
      onPress={() => onReach(season)}
      onFocus={() => onReach(season)}
      preferred={shown}
      focusScale={1}
      style={[s.line, shown ? s.shown : null]}
    >
      <Text variant="labelTv" color={shown ? 'text' : 'textMuted'} lines={2}>
        {label}
      </Text>
    </Focusable>
  );
}

/** The name of a season over its episodes, and how many there are. */
export function SeasonHead({ season }: Readonly<Pick<SeasonLineProps, 'season'>>) {
  const t = useT();
  const held = season.episodes.length;

  return (
    <Box style={s.head}>
      <Text variant="subheadingTv" lines={1}>
        {seasonLabel(t, season)}
      </Text>
      <Text variant="metaTv" color="textMuted" lines={1}>
        {episodeTally(t, { held, total: held })}
      </Text>
    </Box>
  );
}
