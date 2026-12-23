import type { ReactNode } from 'react';
import type { View } from '../router/view';
import { demoAt, sceneAt } from '../story/at-view';
import type { Args } from '../story/derive';
import type { Story } from '../story/story';
import { Matrix } from './matrix.component';

/** What a view draws on the stage. */
function renderBody(story: Story, view: View, args: Args): ReactNode {
  if (view === 'matrix') {
    return <Matrix rows={story.matrix} args={args} render={story.render} />;
  }
  if (view === 'preview' || view === 'docs') {
    return story.render(args);
  }
  return demoAt(story, view)?.render() ?? sceneAt(story, view)?.render(args);
}

export { renderBody };
