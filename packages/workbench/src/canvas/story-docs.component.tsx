import { Box, styles } from '@kromatv/ui/kit';
import { space } from '@kromatv/ui/tokens';
import { memo, useMemo, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView } from 'react-native';
import { DocHeader } from '../page/doc-header.component';
import type { WorkbenchLayout } from '../layout';
import { MdxDoc, MEASURE } from '../mdx/mdx.component';
import { OutlineContext, type Section, sectionAtScroll, useOutline } from '../mdx/outline';
import { outlineOf, PageToc, TOC_WIDTH } from '../page/page-toc.component';
import type { DocComponent, Story } from '../story/story';
import { StoryDocContext } from '../mdx/story-blocks.component';

const JUMP_PAD = space[6];
const SCROLL_HZ = 48;

interface StoryDocsProps {
  story: Story;
  args: Record<string, unknown>;
  content: DocComponent;
  layout: WorkbenchLayout;
}

/** The reading view of a story written as a document. Scrolls itself, so it is
 * given a region to fill rather than a height. */
function StoryDocs({ story, args, content, layout }: Readonly<StoryDocsProps>) {
  const outline = useOutline(story.id);
  const [active, setActive] = useState<string | undefined>(undefined);
  const [scroller, setScroller] = useState<ScrollView | null>(null);

  const listed = outlineOf(outline.sections);
  const top = outline.top;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = sectionAtScroll(listed, top, event.nativeEvent);
    setActive((prev) => (prev === at ? prev : at));
  };

  const jump = (at: Section) => {
    setActive(at.id);
    scroller?.scrollTo({ y: Math.max(0, top + at.y - JUMP_PAD), animated: true });
  };

  // Held open whether or not a story fills it, so the text never moves.
  const rail = layout.mode === 'wide';

  return (
    <OutlineContext.Provider value={outline.sink}>
      <Box flex row minW={0} minH={0}>
        <ScrollView
          key={story.id}
          ref={setScroller}
          onScroll={onScroll}
          scrollEventThrottle={SCROLL_HZ}
          style={s.scroll}
          contentContainerStyle={s.body}
        >
          <Document story={story} args={args} content={content} layout={layout} />
        </ScrollView>
        {rail && listed.length > 0 ? (
          <PageToc sections={listed} active={active} onJump={jump} />
        ) : null}
        {rail && listed.length === 0 ? <Box w={TOC_WIDTH} shrink={0} /> : null}
      </Box>
    </OutlineContext.Provider>
  );
}

const Document = memo(function Document({
  story,
  args,
  content,
  layout,
}: Readonly<StoryDocsProps>) {
  const compact = layout.mode === 'compact';
  const scope = useMemo(() => ({ args, render: story.render }), [args, story.render]);
  return (
    <Box
      w="100%"
      maxW={MEASURE.figure}
      px={layout.gutter}
      pt={compact ? space[4] : space[6]}
      pb={space[16]}
      gap={compact ? space[5] : space[8]}
    >
      <DocHeader overline={story.group} title={story.name} compact={compact} />
      <StoryDocContext.Provider value={scope}>
        <MdxDoc content={content} />
      </StoryDocContext.Provider>
    </Box>
  );
});

const s = styles({
  scroll: { flex: true },
  // Centred by the scroller: a margin would leave its bar beside the text.
  body: { align: 'center', grow: 1 },
});

export { StoryDocs };
