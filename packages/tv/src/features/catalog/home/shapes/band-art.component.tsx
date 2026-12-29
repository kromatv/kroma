import { entryBackdrop, entryId, posterColors } from '@kromatv/core';
import { colors, Img, tintGradient, Veil } from '@kromatv/ui/kit';
import { useClient } from '#tv/shared/navigation/router';
import type { SectionTitle } from './shape-props';

// A backdrop master is a TMDB w1280, so nothing sharper exists.
const BAND_W = 1280;

const RAMP = [
  `linear-gradient(180deg, ${colors.bg} 0%, transparent 24%, transparent 46%, ${colors.bg} 100%)`,
  `linear-gradient(90deg, ${colors.bg} 4%, transparent 62%)`,
].join(', ');

interface BandArtProps {
  entry: SectionTitle;
}

/** The picture of `entry` across the whole page, melting into the page above and under it. */
export function BandArt({ entry }: Readonly<BandArtProps>) {
  const client = useClient();

  return (
    <>
      <Img
        src={entryBackdrop(client, entry, BAND_W)}
        background={tintGradient(posterColors(entryId(entry)))}
        position="50% 24%"
        layered
        opaque
        fill
      />
      <Veil ramp={RAMP} />
    </>
  );
}
