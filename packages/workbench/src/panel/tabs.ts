import type { IconName } from '@kromatv/ui/kit';
import type { PlayRunner } from '../play/play';
import { propCount } from '../story/props';
import type { Story } from '../story/story';

type TabId = 'adjust' | 'play' | 'props';

interface Tab {
  id: TabId;
  name: string;
  glyph: IconName;
  count: number;
}

interface Inspected {
  story: Story;
  run: PlayRunner;
  showControls: boolean;
}

/** The tabs a story has something to put in. Its document is not one of them:
 * it reads on the canvas. */
function tabsFor({ story, run, showControls }: Inspected): Tab[] {
  const tabs: Tab[] = [];
  if (showControls && story.controls.length > 0) {
    tabs.push({
      id: 'adjust',
      name: 'Controls',
      glyph: 'adjustments-horizontal',
      count: story.controls.length,
    });
  }
  if (run.playable) {
    tabs.push({
      id: 'play',
      name: 'Interactions',
      glyph: 'player-play',
      count: run.steps.length,
    });
  }
  if (story.props.length > 0) {
    tabs.push({ id: 'props', name: 'Props', glyph: 'braces', count: propCount(story.props) });
  }
  return tabs;
}

export type { Inspected, Tab, TabId };
export { tabsFor };
