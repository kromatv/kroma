// Outside the article's scroller, so it stays in place: a television has no `position: sticky`.

import { Box, Focusable, styles, sv, Text } from '@kromatv/ui/kit';
import { space } from '@kromatv/ui/tokens';
import { ScrollView } from 'react-native';
import type { Section } from '../mdx/outline';

interface PageTocProps {
  sections: readonly Section[];
  /** The section the reader is inside; nothing while the article is still on
   *  its opening lines. */
  active?: string;
  onJump: (section: Section) => void;
}

// Two headings are no structure.
const LEAST_SECTIONS = 3;

const DEEPEST = 3;

/** The headings worth listing, in reading order. */
function outlineOf(sections: readonly Section[]): readonly Section[] {
  return sections.filter((section) => section.level <= DEEPEST);
}

/** Whether an article has enough structure to be worth a list of its own. */
function hasOutline(sections: readonly Section[]): boolean {
  return outlineOf(sections).length >= LEAST_SECTIONS;
}

function PageToc({ sections, active, onJump }: Readonly<PageTocProps>) {
  return (
    <Box w={TOC_WIDTH} shrink={0} pt={space[10]} ps={GUTTER} pe={space[4]} style={s.aside}>
      <Text variant="overline" color="textDim" style={s.title}>
        On this page
      </Text>
      <ScrollView style={s.scroll} contentContainerStyle={s.list}>
        {sections.map((section) => (
          <Entry
            key={section.id}
            section={section}
            active={section.id === active}
            onPress={() => onJump(section)}
          />
        ))}
      </ScrollView>
    </Box>
  );
}

function Entry({
  section,
  active,
  onPress,
}: Readonly<{ section: Section; active: boolean; onPress: () => void }>) {
  return (
    <Focusable
      label={section.label}
      ring={false}
      focusScale={1}
      onPress={onPress}
      sv={tocEntry}
      vars={{ active, deep: section.level >= DEEPEST }}
    >
      {({ slots }) => (
        <Text variant="meta" style={slots.label} lines={2}>
          {section.label}
        </Text>
      )}
    </Focusable>
  );
}

const TOC_WIDTH = 252;

const GUTTER = space[6];

// So the title lines up with the entries' words, not with their borders.
const RAIL = 2;

const s = styles({
  aside: { borderStartWidth: 1, borderStartColor: 'border' },
  title: { paddingStart: RAIL + space[3], paddingBottom: space[3] },
  scroll: { grow: 0, shrink: 1 },
  list: { pb: space[6] },
});

const tocEntry = sv({
  slots: {
    root: {
      py: space[2],
      ps: space[3],
      pe: space[2],
      borderStartWidth: RAIL,
      borderStartColor: 'border',
      radius: 'xs',
      // Square where it meets the rail, or the corner would break the line.
      borderTopStartRadius: 0,
      borderBottomStartRadius: 0,
      ':hover': { bg: 'tint/5' },
      ':focus': { bg: 'tint/8' },
    },
    label: { color: 'textMuted', fontWeight: '600', fontSize: 12.5, lineHeight: 17 },
  },
  variants: {
    deep: {
      true: {
        root: { ps: space[3] + space[3], py: space[1] + 2 },
        label: { color: 'textDim', fontWeight: '500', fontSize: 12 },
      },
    },
    // No change of weight, which would wrap a heading again while the reader scrolls.
    active: {
      true: {
        root: { borderStartColor: 'accent', bg: 'accentSoft' },
        label: { color: 'accentText' },
      },
    },
  },
  defaults: { active: false, deep: false },
});

export type { PageTocProps };
export { hasOutline, outlineOf, PageToc, TOC_WIDTH };
