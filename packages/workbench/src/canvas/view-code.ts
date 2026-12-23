import type { View } from '../router/view';
import { demoAt, sceneAt } from '../story/at-view';
import type { Args } from '../story/derive';
import { snippet } from '../story/snippet';
import type { Story } from '../story/story';
import { fullyInlined, inlineArgs } from './story-code-inline';

// A story that names its component is drawn from the args, so the generated call
// is what drew it. One whose render the build could not read shows nothing
// rather than a guess.
function written(code: string | undefined, story: Story, args: Args): string | null {
  return inlineArgs(code, args) ?? (story.named ? snippet(story, args) : null);
}

function previewCode(story: Story, args: Args): string | null {
  const authored = fullyInlined(story.code, args);
  if (authored) {
    return authored;
  }
  const adjustable = story.controls.some((control) => control.variant);
  return adjustable ? snippet(story, args) : written(story.code, story, args);
}

/** The code behind a view: what its author wrote wherever the build could read
 * it, with the args on the canvas written in, else the call site the controls
 * describe. Null for a view with no one piece of code, such as the matrix. */
function viewCode(story: Story, view: View, args: Args): string | null {
  if (view === 'preview') {
    return previewCode(story, args);
  }
  if (view.startsWith('scene:')) {
    return written(sceneAt(story, view)?.code || story.code, story, args);
  }
  return demoAt(story, view)?.code ?? null;
}

export { viewCode };
