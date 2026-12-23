import { Box, Spinner } from '@kromatv/ui/kit';
import type { StoryEntry } from '../discovery/entry';
import { Toolbar, type ToolbarProps } from '../toolbar/toolbar.component';
import { StoryHeading } from './story-heading.component';

interface StoryPendingProps extends ToolbarProps {
  entry: StoryEntry;
}

/** The canvas while a story's module is on its way: the chrome the index already
 * knows about, and a busy stage at the height the real one takes. */
function StoryPending({ entry, ...chrome }: Readonly<StoryPendingProps>) {
  const { layout } = chrome;
  return (
    <Box flex minW={0} minH={0}>
      <Toolbar {...chrome} />
      <StoryHeading name={entry.name} group={entry.group} layout={layout} />
      <Box flex minH={0} align="center" justify="center" p={layout.stagePad}>
        <Spinner label={`Loading ${entry.name}`} />
      </Box>
    </Box>
  );
}

export { StoryPending };
