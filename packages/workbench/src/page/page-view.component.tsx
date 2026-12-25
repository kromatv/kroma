// Capped at a readable line and centred. A page about a figure says so with `export const width`,
// which widens the canvas and not the prose (`MEASURE` in `mdx-blocks.tsx`).

import { Box, styles } from '@kromatv/ui/kit';
import { space } from '@kromatv/ui/tokens';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView } from 'react-native';
import { DocHeader } from './doc-header.component';
import type { WorkbenchLayout } from '../layout';
import { MdxDoc, MEASURE } from '../mdx/mdx.component';
import { OutlineContext, type Section, sectionAtScroll, useOutline } from '../mdx/outline';
import type { Page, PageWidth } from './page';
import { hasOutline, outlineOf, PageToc, type PageTocProps, TOC_WIDTH } from './page-toc.component';

interface PageViewProps {
  page: Page;
  layout: WorkbenchLayout;
  section?: string;
  onSection?: (id: string) => void;
}

// A number, so `full` still has a maximum on a television.
const WIDTH: Record<PageWidth, number> = {
  reading: MEASURE.prose,
  wide: MEASURE.figure,
  full: 2200,
};

const JUMP_PAD = space[6];

// Often enough to be right, and not once a frame.
const SCROLL_HZ = 48;

// Offsets are fractional and a bounce overshoots, so the end is a band.

function landing(page: string, at: Section, top: number): string {
  return `${page}#${at.id}@${Math.round(top + at.y)}`;
}

/** A whole `.page.mdx`, with its own heading. Scrolls itself, so it is given a
 * region to fill rather than a height. */
function PageView({ page, layout, section, onSection }: Readonly<PageViewProps>) {
  const outline = useOutline(page.id);
  const scroller = useRef<ScrollView>(null);
  const [active, setActive] = useState<string | undefined>(undefined);
  // So a reader who scrolls away is not pulled back by a render.
  const arrived = useRef<string | undefined>(undefined);

  const listed = outlineOf(outline.sections);
  const top = outline.top;

  const scrollTo = useCallback(
    (at: Section, animated: boolean) => {
      scroller.current?.scrollTo({ y: Math.max(0, top + at.y - JUMP_PAD), animated });
    },
    [top],
  );

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = sectionAtScroll(listed, top, event.nativeEvent);
    setActive((prev) => (prev === at ? prev : at));
  };

  const jump = (at: Section) => {
    arrived.current = landing(page.id, at, top);
    setActive(at.id);
    scrollTo(at, true);
    onSection?.(at.id);
  };

  // The target keeps moving for a few passes (a sample is highlighted, a font arrives), so the
  // page follows it wherever it lands, and never twice to the same place.
  const target = section ? outline.sections.find((at) => at.id === section) : undefined;
  useEffect(() => {
    if (!target) {
      return;
    }
    const mark = landing(page.id, target, top);
    if (arrived.current === mark) {
      return;
    }
    arrived.current = mark;
    setActive(target.id);
    scrollTo(target, false);
  }, [target, page.id, scrollTo, top]);

  // Held open whether or not a page fills it, so the text never moves.
  const rail = layout.mode === 'wide';

  return (
    <OutlineContext.Provider value={outline.sink}>
      <Box flex row minW={0}>
        <ScrollView
          // Mounts again with the page, so no old measure outlives it.
          key={page.id}
          ref={scroller}
          onScroll={onScroll}
          scrollEventThrottle={SCROLL_HZ}
          style={s.scroll}
          contentContainerStyle={s.body}
        >
          <Article page={page} layout={layout} />
        </ScrollView>
        {rail ? <Rail sections={listed} active={active} onJump={jump} /> : null}
      </Box>
    </OutlineContext.Provider>
  );
}

function Rail({ sections, active, onJump }: Readonly<PageTocProps>) {
  if (!hasOutline(sections)) {
    return <Box w={TOC_WIDTH} shrink={0} />;
  }
  return <PageToc sections={sections} active={active} onJump={onJump} />;
}

interface ArticleProps {
  page: Page;
  layout: WorkbenchLayout;
}

// The shell renders at every section the reader crosses.
const Article = memo(function Article({ page, layout }: Readonly<ArticleProps>) {
  const compact = layout.mode === 'compact';
  return (
    <Box
      w="100%"
      maxW={WIDTH[page.width ?? 'reading']}
      px={layout.gutter}
      pt={compact ? space[5] : space[10]}
      pb={space[16]}
      gap={compact ? space[5] : space[8]}
    >
      <DocHeader
        overline={page.group}
        title={page.title}
        summary={page.summary}
        compact={compact}
      />
      <MdxDoc content={page.content} />
    </Box>
  );
});

const s = styles({
  scroll: { flex: true },
  // Centred by the scroller: a margin would leave its bar beside the text.
  body: { align: 'center', grow: 1 },
});

export { PageView };
