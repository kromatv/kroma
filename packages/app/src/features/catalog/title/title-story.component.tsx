import { useT } from '@kromatv/ui';
import { Box, ExpandableText, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { SectionRoom } from '../home/shapes/section-room.component';

const SHORT_LINE = 64;
const STORY_LINES = 5;

const s = styles({
  story: { gap: 14, mt: 32, '@lg': { mt: 48 } },
  beside: { row: true, align: 'flex-start', gap: 56 },
  half: { flex: true, minW: 0 },
  words: { gap: 12, maxW: 680 },
});

interface TitleStoryProps {
  tagline?: string | null;
  overview?: string | null;
  /** What follows the story: who made the title, its genres. */
  children?: ReactNode;
}

function Tagline({ children }: Readonly<{ children: string }>) {
  return <Text variant={children.length > SHORT_LINE ? 'heading' : 'h1'}>{children}</Text>;
}

function Words({ overview, children }: Readonly<Omit<TitleStoryProps, 'tagline'>>) {
  const t = useT();

  return (
    <Box style={s.words}>
      {overview ? (
        <ExpandableText lines={STORY_LINES} moreLabel={t('person.readMore')}>
          {overview}
        </ExpandableText>
      ) : null}
      {children}
    </Box>
  );
}

/** What a title is about: the line it is sold with in large type, then its story, beside it once
 *  there is room. Nothing for a title nobody wrote about. */
export function TitleStory({ tagline, ...story }: Readonly<TitleStoryProps>) {
  if (!tagline && !story.overview) {
    return null;
  }
  return (
    <SectionRoom>
      {({ wide, gutters }) => {
        const half = wide && tagline ? s.half : null;
        return (
          <Box style={[s.story, half && s.beside, gutters]}>
            {tagline ? (
              <Box style={half}>
                <Tagline>{tagline}</Tagline>
              </Box>
            ) : null}
            <Box style={half}>
              <Words {...story} />
            </Box>
          </Box>
        );
      }}
    </SectionRoom>
  );
}
