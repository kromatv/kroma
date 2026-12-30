import { useState } from 'react';
import { ArtScrim } from '#ui/components/atoms/art-scrim';
import { Focusable } from '#ui/components/atoms/focusable';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { posterArt, stillArt } from '#ui/lib/image/sample-art';
import { FoldRail } from './fold-rail.component';

export const LIST = ['The Lighthouse', 'Northern Pass', 'A Summer in Lisbon', 'The Last Train'];

const s = styles({
  row: { w: '100%' },
  film: { w: '100%', h: '100%' },
  words: { justify: 'flex-end', p: 20 },
});

export interface ListProps {
  films?: readonly string[];
  /** How wide the open film is, in px. */
  open?: number;
  /** How wide a folded one is, in px. */
  slice?: number;
  gap?: number;
  height?: number;
  onOpen?: (film: string) => void;
}

interface FilmProps extends Pick<ListProps, 'onOpen'> {
  film: string;
  index: number;
}

function Film({ film, index, onOpen }: Readonly<FilmProps>) {
  return (
    <Focusable label={film} onPress={() => onOpen?.(film)} style={s.film}>
      <FoldRail.Frame>
        <FoldRail.Picture>
          <Img src={stillArt(index)} fill />
        </FoldRail.Picture>
        <FoldRail.Folded>
          <Img src={posterArt(index)} fill />
        </FoldRail.Folded>
        <FoldRail.Shade>
          <ArtScrim variant="deep" />
        </FoldRail.Shade>
        <FoldRail.Words style={s.words}>
          <Text variant="title" onArt>
            {film}
          </Text>
        </FoldRail.Words>
      </FoldRail.Frame>
    </Focusable>
  );
}

/** A list whose open film shows its picture and its name, the others their poster. */
export function List({
  films = LIST,
  open = 440,
  slice = 170,
  gap = 12,
  height = 255,
  onOpen,
}: Readonly<ListProps>) {
  const [page, setPage] = useState(0);

  return (
    <FoldRail.Root
      count={films.length}
      page={page}
      onPageChange={setPage}
      open={open}
      slice={slice}
      gap={gap}
      height={height}
      style={s.row}
    >
      {films.map((film, index) => (
        <FoldRail.Item key={film} index={index}>
          <Film film={film} index={index} onOpen={onOpen} />
        </FoldRail.Item>
      ))}
    </FoldRail.Root>
  );
}
