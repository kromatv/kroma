import {
  Box,
  Slideshow,
  type SlideshowRootProps,
  styles,
  type TextProps,
  Veil,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { type RowEntry, titleTarget } from '../row-entry';
import { OpeningPicture } from './opening-picture.component';
import { OpeningWords } from './opening-words.component';

const s = styles({
  narrow: { pb: 148, justify: 'flex-end' },
  wide: { pb: 178, justify: 'flex-end' },
  foot: { absolute: true, start: 0, end: 0 },
  footNarrow: { bottom: 8 },
  footWide: { bottom: 64, row: true, align: 'flex-end', justify: 'space-between', gap: 32 },
});

/** Whether a slideshow of titles sets its controls one over the other or on one line. */
export type SlidesSize = 'narrow' | 'wide';

interface TitleSlidesProps extends Omit<SlideshowRootProps, 'count' | 'children'> {
  entries: readonly RowEntry[];
  title?: string;
  /** Why a title is there, where it says nothing of its own. */
  reason?: string;
  size: SlidesSize;
  /** The rank of the titles among the headings of the page. */
  level?: TextProps['level'];
  /** What keeps words and controls off the sides of the screen. */
  inset: StyleProp<ViewStyle>;
  /** The ramps that keep the words readable and melt the pictures into the page. */
  shade: string;
  /** The controls, which stay in place while the pictures turn. */
  foot: ReactNode;
  /** What else stands over the pictures. */
  children?: ReactNode;
}

type DrawnProps = Pick<
  TitleSlidesProps,
  'entries' | 'reason' | 'size' | 'level' | 'inset' | 'shade' | 'page'
>;

function Drawn({ entries, reason, size, level, inset, shade, page }: Readonly<DrawnProps>) {
  const { openTitle } = useAppPlatform();
  const shown = entries[page];
  const of = (index: number, draw: (row: RowEntry) => ReactNode) => {
    const row = entries[index];
    return row ? draw(row) : null;
  };

  return (
    <>
      <Slideshow.Pictures onPress={() => shown && openTitle(titleTarget(shown.entry))}>
        {(index) => of(index, ({ entry }) => <OpeningPicture entry={entry} />)}
      </Slideshow.Pictures>
      <Veil ramp={shade} />
      <Slideshow.Words style={[s[size], inset]}>
        {(index) =>
          of(index, ({ entry, note }) => (
            <OpeningWords entry={entry} note={note ?? reason} size={size} level={level} />
          ))
        }
      </Slideshow.Words>
    </>
  );
}

/** Titles as full pictures that turn into one another, each with its words ahead of it. */
export function TitleSlides(props: Readonly<TitleSlidesProps>) {
  const { entries, title, reason, size, level, inset, shade, foot, children, page, ...root } =
    props;

  return (
    <Slideshow.Root
      {...root}
      count={entries.length}
      page={page}
      accessibilityLabel={title}
      role="group"
      aria-roledescription="carousel"
    >
      <Drawn {...{ entries, reason, size, level, inset, shade, page }} />
      {children}
      <Box
        style={[s.foot, size === 'wide' ? s.footWide : s.footNarrow, inset]}
        pointerEvents="box-none"
      >
        {foot}
      </Box>
    </Slideshow.Root>
  );
}
