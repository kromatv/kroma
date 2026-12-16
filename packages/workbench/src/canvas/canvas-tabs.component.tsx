// The row of views across the top of the canvas: the preview, the variant
// matrix, each hand-written scene and each worked example.

import { Box, Focusable, Icon, type IconName, styles, sv, Text, useStyles } from '@kromatv/ui/kit';
import type { ColorToken } from '@kromatv/ui/tokens';
import { ScrollView } from 'react-native';
import { RULE, TAB } from '../chrome';
import type { WorkbenchLayout } from '../layout';
import type { View } from '../router/router';
import type { Story } from '../story/story';

interface Tab {
  name: string;
  target: View;
  glyph: IconName;
  demo?: boolean;
}

function viewTabs(story: Story): Tab[] {
  return [
    { name: 'Preview', target: 'preview', glyph: 'eye' },
    // Only a story written as a document earns the reading view; an inline
    // `docs:` string is a sentence, and the inspector is where it reads.
    ...(typeof story.docs === 'function'
      ? [{ name: 'Docs', target: 'docs' as View, glyph: 'file-text' as IconName }]
      : []),
    ...(story.matrix.length > 0
      ? [{ name: 'Matrix', target: 'matrix' as View, glyph: 'layout-grid' as IconName }]
      : []),
    ...story.scenes.map((scene, index) => ({
      name: scene.name,
      target: `scene:${index}` as View,
      glyph: 'photo' as IconName,
    })),
    ...story.demos.map((entry, index) => ({
      name: entry.name,
      target: `demo:${index}` as View,
      glyph: 'player-play' as IconName,
      demo: true,
    })),
  ];
}

function CanvasTabs({
  story,
  view,
  onView,
  layout,
}: Readonly<{
  story: Story;
  view: View;
  onView: (next: View) => void;
  layout: WorkbenchLayout;
}>) {
  const s = useStyles(sDefinition);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.tabRow}
      contentContainerStyle={s.tabRowBody}
    >
      <Box row grow={1} gap={4} px={Math.max(0, layout.gutter - 12)} mt={14} style={RULE}>
        {viewTabs(story).map((tab) => {
          const active = view === tab.target;
          return (
            <Focusable
              key={tab.target}
              label={tab.name}
              ring={false}
              onPress={() => onView(tab.target)}
              sv={canvasTab}
              vars={{ active }}
            >
              {({ focused }) => (
                <Box row align="center" gap={6}>
                  <Icon
                    name={tab.glyph}
                    size={13}
                    color={tabInk(active, focused, tab.demo ? 'accent' : 'text')}
                  />
                  <Text variant="meta" color={tabInk(active, focused, 'text')} style={s.tabLabel}>
                    {tab.name}
                  </Text>
                </Box>
              )}
            </Focusable>
          );
        })}
      </Box>
    </ScrollView>
  );
}

function tabInk(active: boolean, focused: boolean, selected: ColorToken): ColorToken {
  if (active) {
    return selected;
  }
  return focused ? 'textMuted' : 'textDim';
}

const sDefinition = styles({
  tabRow: { grow: 0, shrink: 0 },
  // `flexGrow` keeps the rule under the tabs running the full width of the
  // canvas when the tabs themselves do not fill it.
  tabRowBody: { grow: 1 },
  tabLabel: { fontSize: 13.5, fontWeight: '600' },
});
const canvasTab = sv({
  base: { ...TAB, _focus: { bg: 'white/6' } },
  variants: { active: { true: { borderBottomColor: 'accent' } } },
  defaults: { active: false },
});

export { CanvasTabs };
