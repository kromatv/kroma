import type { ContinueItem } from '@kromatv/client/media';
import { Box, Focusable, type HeldLift, styles, useHover } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const s = styles({ hit: { w: '100%' } });

/** The wide art of a title to resume, else its poster. */
export function useResumeArt({ item }: ContinueItem, width: number): string | null {
  const { client, imageUrl } = useAppPlatform();
  if (!client) {
    return null;
  }
  const { artwork } = client.media;
  return imageUrl(artwork.backdropFor(item, width) ?? artwork.posterFor(item, width));
}

interface ResumeTileProps {
  entry: ContinueItem;
  /** What a screen reader says of the tile. */
  label: string;
  /** The tile's own box. */
  style?: StyleProp<ViewStyle>;
  /** What it is lifted on while held: `page` where words stand outside its picture. Defaults to `bare`. */
  lift?: HeldLift;
  children: (hovered: boolean) => ReactNode;
}

/** A title left part way as one stop: a press plays on, a long press opens its quick actions. */
export function ResumeTile(props: Readonly<ResumeTileProps>) {
  const { entry, label, style, lift = 'bare', children } = props;
  const { PlayLink, PlayPress, TitleMenu } = useAppPlatform();
  const { hovered, hoverProps } = useHover();
  const { id } = entry.item;

  return (
    <Box {...hoverProps} style={style}>
      <PlayPress>
        {(play) => (
          <TitleMenu title={{ kind: 'resume', item: entry.item }} lift={lift}>
            {(hold) => (
              <Focusable {...hold} label={label} onPress={() => play(id)} style={s.hit} asChild>
                <PlayLink id={id}>{children(hovered)}</PlayLink>
              </Focusable>
            )}
          </TitleMenu>
        )}
      </PlayPress>
    </Box>
  );
}
