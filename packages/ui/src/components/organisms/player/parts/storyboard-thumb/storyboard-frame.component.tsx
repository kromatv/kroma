import { Image } from 'react-native';
import type { StoryboardTile } from '#ui/services/storyboard.hook';

/** One frame of a storyboard, for a box the size of `tile` that clips it: the
 *  whole sprite sheet, moved so that the wanted frame lands in the window.
 *  `background-position`, the obvious approach, draws nothing on Apple TV,
 *  where a background image can only be a gradient. */
export function StoryboardFrame({ tile }: Readonly<{ tile: StoryboardTile }>) {
  return (
    <Image
      source={{ uri: tile.sheet }}
      // `stretch`: any fitting mode would letterbox the sheet and every frame would land beside
      // its window.
      resizeMode="stretch"
      style={{
        position: 'absolute',
        start: tile.offsetX,
        top: tile.offsetY,
        // Scaled as a layer: a view of `sheetWidth * scale` pixels can pass a television's texture
        // limit and draw nothing, with no error.
        width: tile.sheetWidth,
        height: tile.sheetHeight,
        transformOrigin: '0 0',
        transform: [{ scale: tile.scale }],
      }}
    />
  );
}
