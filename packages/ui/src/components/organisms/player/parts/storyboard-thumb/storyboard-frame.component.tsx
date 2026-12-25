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
      // `stretch`: the sheet is drawn at exactly the size asked for. Any
      // fitting mode would letterbox it and every frame would land off-window.
      resizeMode="stretch"
      style={{
        position: 'absolute',
        start: tile.offsetX,
        top: tile.offsetY,
        // The sheet's OWN size, scaled as a layer: asking the image view for
        // `sheetWidth * scale` pixels instead can exceed the GPU's texture
        // limit on a television, drawing nothing with no error.
        width: tile.sheetWidth,
        height: tile.sheetHeight,
        transformOrigin: '0 0',
        transform: [{ scale: tile.scale }],
      }}
    />
  );
}
