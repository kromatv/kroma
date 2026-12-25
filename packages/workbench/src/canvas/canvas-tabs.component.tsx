import { Box, Focusable, Icon, type IconName, styles, sv, Text } from '@kromatv/ui/kit';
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

const s = styles({
  tabRow: { grow: 0, shrink: 0 },
  tabRowBody: { grow: 1 },
  tabLabel: { fontSize: 13.5, fontWeight: '600' },
});
const canvasTab = sv({
  base: { ...TAB, ':focus': { bg: 'white/6' } },
  variants: { active: { true: { borderBottomColor: 'accent' } } },
  defaults: { active: false },
});

export { CanvasTabs };
