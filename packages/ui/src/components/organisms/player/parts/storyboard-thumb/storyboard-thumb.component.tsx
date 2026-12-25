import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { gradient } from '#ui/lib/style/css';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import { StoryboardFrame } from './storyboard-frame.component';

const s = styles({
  vignette: { pointerEvents: 'none' },
});
const TILE_VIGNETTE = 'radial-gradient(120% 120% at 50% 35%, transparent, rgba(0,0,0,0.5))';

export function StoryboardThumb({ tile }: Readonly<{ tile: StoryboardTile }>) {
  return (
    <Box
      w={tile.width}
      h={tile.height}
      radius="sm"
      overflow="hidden"
      borderWidth={2}
      border="rgba(255, 255, 255, 0.3)"
      bg="black"
    >
      <StoryboardFrame tile={tile} />
      <Box fill style={[s.vignette, gradient(TILE_VIGNETTE)]} />
    </Box>
  );
}
