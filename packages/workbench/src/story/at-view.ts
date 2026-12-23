import type { PlayFunction } from '../play/play-types';
import type { View } from '../router/view';
import { viewIndex } from '../router/view';
import type { DemoDef, Scene, Story } from './story';

function sceneAt(story: Story, view: View): Scene | undefined {
  return view.startsWith('scene:') ? story.scenes[viewIndex(view)] : undefined;
}

function demoAt(story: Story, view: View): DemoDef | undefined {
  return view.startsWith('demo:') ? story.demos[viewIndex(view)] : undefined;
}

/** The prose over the stage: what the scene or the demo on it says of itself. */
function docsAt(story: Story, view: View): string | undefined {
  return (sceneAt(story, view) ?? demoAt(story, view))?.docs;
}

/** The script a view runs. A scene may drive the component differently enough
 * to want its own; one that has none runs the story's. */
function playAt(story: Story, view: View): PlayFunction | undefined {
  if (view === 'docs' || view.startsWith('demo:')) {
    return undefined;
  }
  return sceneAt(story, view)?.play ?? story.play;
}

export { demoAt, docsAt, playAt, sceneAt };
