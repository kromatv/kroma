import { Box } from '@kromatv/ui/kit';
import { StoryPending } from '../canvas/story-pending.component';
import { StoryCanvas } from '../canvas/story-canvas.component';
import { RULE } from '../chrome';
import type { Page } from '../page/page';
import { PageView } from '../page/page-view.component';
import { IconTool } from '../toolbar/toolbar-menu.component';
import type { Bench } from './bench.hook';

interface MainProps {
  bench: Bench;
}

/** What the canvas holds: an article, a component, or one still loading. */
function Main({ bench }: Readonly<MainProps>) {
  const { page } = bench.opened;
  return page ? <Article bench={bench} page={page} /> : <Canvas bench={bench} />;
}

function Article({ bench, page }: Readonly<MainProps & { page: Page }>) {
  const { at, drawer, go, layout, regions } = bench;
  return (
    <Box flex minW={0}>
      {regions.list === 'drawer' ? (
        <Box row align="center" px={layout.gutter - 8} py={5} bg="bg" z={2} style={RULE}>
          <IconTool glyph="list" label="Browse components" onPress={drawer.show} />
        </Box>
      ) : null}
      <PageView
        page={page}
        layout={layout}
        section={at.section}
        onSection={(id) => go({ section: id })}
      />
    </Box>
  );
}

function Canvas({ bench }: Readonly<MainProps>) {
  const { drawer, edits, go, layout, lenses, opened, regions, run, stage, story } = bench;
  const chrome = {
    stage,
    lenses,
    layout,
    onMenu: regions.list === 'drawer' ? drawer.show : undefined,
  };
  if (!story) {
    return <StoryPending entry={opened.entry} {...chrome} />;
  }
  return (
    <StoryCanvas
      story={story}
      view={opened.view}
      onView={(next) => go({ view: next })}
      args={edits.args}
      run={run}
      {...chrome}
    />
  );
}

export { Main };
