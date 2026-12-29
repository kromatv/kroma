import { ClipSoundButton } from '@kromatv/app';
import { type PreviewedTitle, usePreviewClip } from '@kromatv/ui';
import { Box, PreviewClip } from '@kromatv/ui/kit';
import { useIsFocused } from 'expo-router';
import { useBrandFilm } from '#mobile/lib/brand-film';
import { useGutters } from '#mobile/lib/layout';
import { useClient } from '#mobile/lib/session';

/** How tall the button of the sound is, in points. */
export const SOUND_ROOM = 44;

interface HeroClipProps {
  title: PreviewedTitle | null;
  away: boolean;
  onShow: (shown: boolean) => void;
}

/** The preview clip of a title over the artwork of its page. It holds while the
 *  artwork is `away` or another page or the brand film is over this one. */
export function HeroClip({ title, away, onShow }: Readonly<HeroClipProps>) {
  const inFront = useIsFocused();
  const { isOver } = useBrandFilm();
  return (
    <PreviewClip
      {...usePreviewClip(useClient(), title)}
      paused={away || !inFront || !isOver}
      onShow={onShow}
    />
  );
}

/** The sound of the clip, at the end of the line over the title. */
export function HeroSound() {
  const gutters = useGutters();
  return (
    <Box align="flex-end" style={gutters.style}>
      <ClipSoundButton diameter={SOUND_ROOM} />
    </Box>
  );
}
