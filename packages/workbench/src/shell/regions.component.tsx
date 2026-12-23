import { Box, Focusable, Resizable, styles, useStyles } from '@kromatv/ui/kit';
import { DOCK_COLLAPSED, MIN_CANVAS, REGION_MIN } from '../layout';
import { Panel } from '../panel/panel.component';
import { Sidebar } from '../sidebar/sidebar.component';
import { controlsRole } from '../story/story';
import type { Bench } from './bench.hook';
import { Main } from './main.component';

const COLUMN_STORE = 'kroma:workbench-columns';
const DOCK_STORE = 'kroma:workbench-dock';

interface RegionProps {
  bench: Bench;
}

/** The component list, the canvas and the inspector, where the window puts them. */
function Regions({ bench }: Readonly<RegionProps>) {
  const { layout, regions } = bench;
  const column = regions.list === 'column';
  const side = regions.inspector === 'side';
  return (
    // A group reads its direct children to find its panels and seams, so a
    // fragment around a pair would hide both from it.
    <Resizable.Root autoSaveId={COLUMN_STORE}>
      {column ? (
        <Resizable.Panel defaultSize={`${layout.navWidth}px`} minSize={`${REGION_MIN.nav}px`}>
          <ComponentList bench={bench} />
        </Resizable.Panel>
      ) : null}
      {column ? <Resizable.Handle label="Resize the component list" /> : null}
      <Resizable.Panel minSize={`${MIN_CANVAS.width}px`}>
        {regions.inspector === 'below' ? <DockedMain bench={bench} /> : <Main bench={bench} />}
      </Resizable.Panel>
      {side ? <Resizable.Handle label="Resize the inspector" /> : null}
      {side ? (
        <Resizable.Panel defaultSize={`${layout.panelWidth}px`} minSize={`${REGION_MIN.panel}px`}>
          <Inspector bench={bench} />
        </Resizable.Panel>
      ) : null}
    </Resizable.Root>
  );
}

function DockedMain({ bench }: Readonly<RegionProps>) {
  const { layout } = bench;
  const compact = layout.mode === 'compact';
  return (
    <Resizable.Root orientation="vertical" autoSaveId={DOCK_STORE}>
      <Resizable.Panel minSize={`${MIN_CANVAS.height}px`}>
        <Main bench={bench} />
      </Resizable.Panel>
      <Resizable.Handle label="Resize the inspector" />
      <Resizable.Panel
        defaultSize={`${compact ? DOCK_COLLAPSED : layout.panelHeight}px`}
        minSize={`${REGION_MIN.dock}px`}
        collapsible={compact}
        collapsedSize={`${DOCK_COLLAPSED}px`}
      >
        <Inspector bench={bench} />
      </Resizable.Panel>
    </Resizable.Root>
  );
}

function Inspector({ bench }: Readonly<RegionProps>) {
  const { edits, layout, opened, run, story } = bench;
  if (!story) {
    return null;
  }
  const controls = controlsRole(story, opened.view);
  return (
    <Panel
      story={story}
      args={edits.args}
      onChange={edits.change}
      onReset={edits.reset}
      showControls={controls.show}
      showReset={controls.reset}
      run={run}
      layout={layout}
    />
  );
}

function ComponentList({ bench, onClose }: Readonly<RegionProps & { onClose?: () => void }>) {
  return (
    <Sidebar
      stories={bench.entries}
      brand={bench.brand}
      title={bench.title}
      footer={bench.footer}
      pages={bench.pages}
      onOpenPage={bench.openPage}
      selected={bench.selected}
      onSelect={bench.openStory}
      onSearch={bench.search.show}
      layout={bench.layout}
      onClose={onClose}
    />
  );
}

/** The component list over the canvas, shut by the sliver of canvas beside it. */
function ListDrawer({ bench }: Readonly<RegionProps>) {
  const s = useStyles(sDefinition);
  const { close } = bench.drawer;
  return (
    // Above the toolbar (30) and below the palette (40). A box around the list
    // would collapse it: this row stretches its direct children only.
    <Box absolute top={0} end={0} bottom={0} start={0} row z={35}>
      <ComponentList bench={bench} onClose={close} />
      <Focusable label="Close component list" ring={false} onPress={close} style={s.scrim} />
    </Box>
  );
}

const sDefinition = styles({ scrim: { flex: true, bg: 'bg/60' } });

export { ListDrawer, Regions };
