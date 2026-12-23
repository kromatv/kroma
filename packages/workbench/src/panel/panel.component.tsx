import { Box, Icon, IconButton, styles, Text, useResizablePanel, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { RULE, RULE_TOP } from '../chrome';
import type { WorkbenchLayout } from '../layout';
import type { Args } from '../story/derive';
import { Controls } from './controls.component';
import { Interactions } from './interactions.component';
import { PropTable } from './prop-table.component';
import { TabButton } from './tab-button.component';
import { type Inspected, type TabId, tabsFor } from './tabs';

interface PanelProps extends Inspected {
  args: Args;
  onChange: (key: string, value: unknown) => void;
  onReset: () => void;
  showReset: boolean;
  layout: WorkbenchLayout;
}

function useDock({ mode }: WorkbenchLayout) {
  const region = useResizablePanel();
  const collapsible = mode === 'compact';
  const open = !(collapsible && region.collapsed);
  return {
    collapsible,
    open,
    show: region.expand,
    toggle: open ? region.collapse : region.expand,
  };
}

/** The inspector: what a story says about itself, and what a reader can change.
 * Under a phone's canvas it shuts to its tab row. */
function Panel(props: Readonly<PanelProps>) {
  const s = useStyles(sDefinition);
  const docked = props.layout.panel === 'below';
  const dock = useDock(props.layout);
  const [wanted, setWanted] = useState<TabId>('adjust');
  const tabs = tabsFor(props);
  const active = (tabs.find((tab) => tab.id === wanted) ?? tabs[0])?.id;
  const pick = (id: TabId) => {
    setWanted(id);
    dock.show();
  };

  return (
    <Box flex minH={0} bg="surface1" style={docked ? RULE_TOP : s.side}>
      <Box row align="center" shrink={0} style={RULE}>
        {dock.collapsible ? <Handle open={dock.open} onPress={dock.toggle} /> : null}
        {tabs.map((tab) => (
          <TabButton
            key={tab.id}
            tab={tab}
            active={dock.open && tab.id === active}
            onPress={() => pick(tab.id)}
          />
        ))}
      </Box>
      {dock.open ? (
        <ScrollView style={s.scroll} contentContainerStyle={docked ? s.dockBody : s.sideBody}>
          <PanelBody {...props} tab={active} />
        </ScrollView>
      ) : null}
    </Box>
  );
}

function PanelBody({
  tab,
  story,
  args,
  run,
  onChange,
  onReset,
  showReset,
}: Readonly<PanelProps & { tab: TabId | undefined }>) {
  if (tab === 'adjust') {
    return (
      <Controls
        controls={story.controls}
        args={args}
        onChange={onChange}
        onReset={showReset ? onReset : undefined}
      />
    );
  }
  if (tab === 'play') {
    return (
      <Interactions steps={run.steps} status={run.status} error={run.error} onReplay={run.replay} />
    );
  }
  if (tab === 'props') {
    return <PropTable name={story.name} sections={story.props} />;
  }
  return (
    <Text variant="meta" color="textDim">
      This story has nothing to adjust.
    </Text>
  );
}

function Handle({ open, onPress }: Readonly<{ open: boolean; onPress: () => void }>) {
  const s = useStyles(sDefinition);

  return (
    <IconButton
      variant="ghost"
      diameter={35}
      radius={0}
      label={open ? 'Hide the inspector' : 'Show the inspector'}
      ring={false}
      focusScale={1}
      style={s.handle}
      onPress={onPress}
    >
      <Icon name={open ? 'chevron-down' : 'chevron-up'} size={15} color="textMuted" />
    </IconButton>
  );
}

const sDefinition = styles({
  scroll: { flex: true },
  side: { borderStartWidth: 1, borderStartColor: 'border' },
  sideBody: { p: 16, pb: 56 },
  dockBody: { px: 20, py: 18, pb: 32 },
  handle: { h: 37 },
});

export { Panel };
