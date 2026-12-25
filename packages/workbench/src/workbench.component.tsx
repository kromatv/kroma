import { Box, FocusScope, KitProvider } from '@kromatv/ui/kit';
import { type ReactNode, useMemo } from 'react';
import { shotStage } from './canvas/shot';
import { renderBody } from './canvas/render-body';
import { CommandPalette } from './command/command';
import { type Registry, storyEntries } from './discovery/entry';
import { SourceProvider, type StorySource } from './history/source';
import type { Page } from './page/page';
import { pathRouter, type WorkbenchRouter } from './router/router';
import { type Bench, type BenchProps, useBench } from './shell/bench.hook';
import { openedAt } from './shell/opened';
import { ListDrawer, Regions } from './shell/regions.component';
import type { ToolbarLens } from './toolbar/toolbar.component';

interface WorkbenchProps {
  /** Compiled stories, or the index `indexVite` builds - the shell reads the
   *  two the same way and fetches what the index has not got yet. */
  stories: Registry;
  /** Standalone articles, addressed at `page/<id>` and listed above the tree. */
  pages?: readonly Page[];
  brand?: ReactNode;
  title?: string;
  footer?: ReactNode;
  lenses?: readonly ToolbarLens[];
  /** Defaults to `pathRouter()`, degrading to memory off the web. */
  router?: WorkbenchRouter;
  /** Where the stories' code is published, for the toolbar to link to. */
  source?: StorySource;
}

// Built once: an adapter is a hook, and a fresh one per render would remount
// its state.
const DEFAULT_ROUTER = pathRouter();

function Workbench(props: Readonly<WorkbenchProps>) {
  return (
    <KitProvider config={{ remote: true }}>
      <FocusScope>
        <WorkbenchShell {...props} />
      </FocusScope>
    </KitProvider>
  );
}

function WorkbenchShell({
  stories,
  router = DEFAULT_ROUTER,
  source,
  ...host
}: Readonly<WorkbenchProps>) {
  // The router is a hook held in a prop. React Compiler takes the call for a
  // plain function and keeps its first answer, so navigating moves nothing.
  'use no memo';
  const entries = useMemo(() => storyEntries(stories), [stories]);
  const [at, go] = router();
  const opened = openedAt(at, { entries, pages: host.pages });
  if (!opened) {
    return null;
  }
  const openPath = opened.entry.path;
  return (
    <SourceProvider binding={source ? { source, stories: entries, openPath, go } : null}>
      <OpenBench {...host} entries={entries} at={at} go={go} opened={opened} />
    </SourceProvider>
  );
}

function OpenBench(props: Readonly<BenchProps>) {
  const bench = useBench(props);
  if (bench.at.shot) {
    return screenshot(bench);
  }
  return (
    <Box flex bg="bg">
      <Regions bench={bench} />
      {bench.drawer.open ? <ListDrawer bench={bench} /> : null}
      {bench.search.open ? <Search bench={bench} /> : null}
    </Box>
  );
}

function screenshot({ at, edits, entries, layout, opened, stage, story }: Bench): ReactNode {
  return shotStage({
    listOnly: !at.story,
    stories: entries,
    story,
    body: story ? renderBody(story, opened.view, edits.args) : null,
    surface: stage.surface,
    width: layout.width,
  });
}

function Search({ bench }: Readonly<{ bench: Bench }>) {
  return (
    <CommandPalette
      stories={bench.entries}
      pages={bench.pages}
      selected={bench.selected}
      onSelect={(id, isPage) => (isPage ? bench.openPage(id) : bench.openStory(id))}
      onClose={bench.search.close}
    />
  );
}

export type { WorkbenchProps };
export { Workbench };
