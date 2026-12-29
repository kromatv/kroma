import type { HomeEntry } from '@kromatv/core';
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
  /** What plays on the picture of a title, under the shade. */
  renderClip?: (entry: HomeEntry, index: number) => ReactNode;
  /** The ramps that keep the words readable and melt the pictures into the page. */
  shade: string;
  /** The controls, which stay in place while the pictures turn. */
  foot: ReactNode;
  /** What else stands over the pictures. */
  children?: ReactNode;
}

type PicturesProps = Pick<TitleSlidesProps, 'entries' | 'page' | 'renderClip'>;

function Pictures({ entries, page, renderClip }: Readonly<PicturesProps>) {
  const { openTitle } = useAppPlatform();
  const shown = entries[page];

  return (
    <Slideshow.Pictures onPress={() => shown && openTitle(titleTarget(shown.entry))}>
      {(index) => {
        const entry = entries[index]?.entry;
        return entry ? (
          <>
            <OpeningPicture entry={entry} />
            {renderClip?.(entry, index)}
          </>
        ) : null;
      }}
    </Slideshow.Pictures>
  );
}

type WordsProps = Pick<TitleSlidesProps, 'entries' | 'reason' | 'size' | 'level' | 'inset'>;

function Words({ entries, reason, size, level, inset }: Readonly<WordsProps>) {
  return (
    <Slideshow.Words style={[s[size], inset]}>
      {(index) => {
        const row = entries[index];
        return row ? (
          <OpeningWords entry={row.entry} note={row.note ?? reason} size={size} level={level} />
        ) : null;
      }}
    </Slideshow.Words>
  );
}

/** Titles as full pictures that turn into one another, each with its words ahead of it. */
export function TitleSlides(props: Readonly<TitleSlidesProps>) {
  const { entries, title, reason, size, level, inset, shade, renderClip, foot, children, ...root } =
    props;

  return (
    <Slideshow.Root
      {...root}
      count={entries.length}
      accessibilityLabel={title}
      role="group"
      aria-roledescription="carousel"
    >
      <Pictures entries={entries} page={root.page} renderClip={renderClip} />
      <Veil ramp={shade} />
      <Words {...{ entries, reason, size, level, inset }} />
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
