import type { Season } from '@kromatv/client/media';
import { episodeTally, seasonCaption } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, styles, Text } from '@kromatv/ui/kit';

const s = styles({ words: { gap: 14, maxW: 900, pb: 12 } });

/** The season the remote is choosing: its name, how many episodes it has and what it is about. */
export function SeasonWords({ season }: Readonly<{ season: Season }>) {
  const t = useT();
  const held = season.episodes.length;
  const { title, overline } = seasonCaption(t, season, episodeTally(t, { held, total: held }));

  return (
    <Box style={s.words}>
      <Text variant="bannerTv" lines={2} onArt>
        {title}
      </Text>
      <Text variant="labelTv" color="text/82" onArt>
        {overline}
      </Text>
      {season.overview ? (
        <Text variant="bodyTv" color="text/82" lines={5} onArt>
          {season.overview}
        </Text>
      ) : null}
    </Box>
  );
}
