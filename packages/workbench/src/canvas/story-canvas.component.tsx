import { Box } from '@kromatv/ui/kit';
import { RichText } from '../mdx/docs.component';
import type { PlayRunner } from '../play/play';
import type { View } from '../router/view';
import { docsAt } from '../story/at-view';
import type { Args } from '../story/derive';
import type { Story } from '../story/story';
import { Toolbar, type ToolbarProps } from '../toolbar/toolbar.component';
import { CanvasTabs } from './canvas-tabs.component';
import { CodeBar } from './code-bar.component';
import { renderBody } from './render-body';
import { StoryDocs } from './story-docs.component';
import { StoryHeading } from './story-heading.component';
import { viewCode } from './view-code';
import { ViewportFrame } from './viewport-frame.component';

interface StoryCanvasProps extends ToolbarProps {
  story: Story;
  view: View;
  onView: (next: View) => void;
  args: Args;
  run: PlayRunner;
}

/** One story on the canvas: its toolbar, the tabs across its views, and the one
 * being looked at. */
function StoryCanvas({ lenses, onMenu, ...shown }: Readonly<StoryCanvasProps>) {
  const { story, view, onView, args, stage, layout } = shown;
  const tabs = <CanvasTabs story={story} view={view} onView={onView} layout={layout} />;
  return (
    // `minW={0}` stops a wide story from pushing the column past the window
    // instead of scrolling inside it.
    <Box flex minW={0} minH={0}>
      <Toolbar stage={stage} lenses={lenses} onMenu={onMenu} layout={layout} />
      {view === 'docs' && typeof story.docs === 'function' ? (
        <>
          {tabs}
          <StoryDocs story={story} args={args} content={story.docs} layout={layout} />
        </>
      ) : (
        <>
          <StoryHeading name={story.name} group={story.group} layout={layout} />
          {tabs}
          <Stage {...shown} />
        </>
      )}
    </Box>
  );
}

type StageProps = Omit<StoryCanvasProps, 'lenses' | 'onMenu'>;

function Stage(props: Readonly<StageProps>) {
  const { story, view, args, layout } = props;
  const docs = docsAt(story, view);
  const code = viewCode(story, view, args);
  return (
    <>
      {docs ? (
        <Box px={layout.gutter} pt={14}>
          <RichText variant="meta" color="textDim">
            {docs}
          </RichText>
        </Box>
      ) : null}
      <Framed {...props} />
      {code ? (
        <CodeBar
          key={view}
          code={code}
          defaultOpen={view.startsWith('demo:') && layout.mode !== 'compact'}
          layout={layout}
        />
      ) : null}
    </>
  );
}

function Framed({ story, view, args, run, stage, layout }: Readonly<StageProps>) {
  const { stage: host } = run;
  return (
    <ViewportFrame
      viewport={stage.viewport}
      surface={stage.surface}
      pad={story.pad}
      width={story.width}
      rotate={stage.rotate}
      inset={layout.stagePad}
    >
      {/* Fills the frame rather than hugging its content: a story written as
          `flex` resolves to no height at all against a parent with none. */}
      <Box ref={host} flex minH={0}>
        {renderBody(story, view, args)}
      </Box>
    </ViewportFrame>
  );
}

export { StoryCanvas };
