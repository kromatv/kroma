import { moduleTint, tintRamp } from '@kromatv/core';
import { Banner, Box, ShelfTile } from '@kromatv/ui/kit';
import { iconSvg } from '../../design/icon-svg';
import { pictureUrl } from '../lib/picture';
import { useIcon } from '../state/studio-context';
import { LivePicture } from './live-picture.component';

const SMALL = [48, 32, 24, 16];

function Small({ picture }: Readonly<{ picture: string }>) {
  return (
    <Box row align="center" gap={14}>
      {SMALL.map((side) => (
        <LivePicture key={side} src={picture} side={side} />
      ))}
    </Box>
  );
}

/** The icon where KROMA shows it: the page of its module, on the colours it
 *  gives, a row of the store and the sizes it shrinks to. */
export function InKroma() {
  const { desk, design } = useIcon();
  const picture = pictureUrl(iconSvg(design, desk.name));
  return (
    <Box gap={20}>
      <Banner.Root ramp={tintRamp(moduleTint(picture))}>
        <Banner.Media src={picture} />
        <Banner.Title>{desk.name}</Banner.Title>
        {desk.tagline ? <Banner.Subtitle>{desk.tagline}</Banner.Subtitle> : null}
      </Banner.Root>
      <Box row wrap align="center" gapX={32} gapY={16}>
        <Box grow={1} shrink={1} basis={280}>
          <ShelfTile.Root>
            <ShelfTile.Media src={picture} />
            <ShelfTile.Label>{desk.name}</ShelfTile.Label>
            {desk.tagline ? <ShelfTile.Hint>{desk.tagline}</ShelfTile.Hint> : null}
          </ShelfTile.Root>
        </Box>
        <Small picture={picture} />
      </Box>
    </Box>
  );
}
