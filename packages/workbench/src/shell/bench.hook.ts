import { useCommandKey } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { useStageView } from '../canvas/stage-view.hook';
import { useStory } from '../discovery/entry';
import { useLayout, type WorkbenchLayout } from '../layout';
import { usePlay } from '../play/play';
import type { Navigate, WorkbenchLocation } from '../router/router';
import { playAt } from '../story/at-view';
import type { ToolbarLens } from '../toolbar/toolbar.component';
import { useEdits } from './edits.hook';
import type { Library, Opened } from './opened';
import { regionsFor } from './regions';

interface BenchProps extends Library {
  at: WorkbenchLocation;
  go: Navigate;
  opened: Opened;
  brand?: ReactNode;
  title?: string;
  footer?: ReactNode;
  lenses?: readonly ToolbarLens[];
}

function useListDrawer(layout: WorkbenchLayout) {
  const [open, setOpen] = useState(false);
  if (layout.nav === 'column' && open) {
    setOpen(false);
  }
  return { open, show: () => setOpen(true), close: () => setOpen(false) };
}

function useSearch() {
  const [open, setOpen] = useState(false);
  const show = () => setOpen(true);
  useCommandKey(show);
  return { open, show, close: () => setOpen(false) };
}

function useOpened({ entry, page, view }: Opened) {
  const story = useStory(page ? undefined : entry);
  const edits = useEdits(story, entry.id);
  const stage = useStageView(story);
  const run = usePlay(story ? playAt(story, view) : undefined);
  return { story, edits, stage, run };
}

/** Everything the workbench holds about what is open, for its parts to draw. */
function useBench(props: Readonly<BenchProps>) {
  const { go, opened } = props;
  const layout = useLayout();
  const drawer = useListDrawer(layout);
  const search = useSearch();
  const canvas = useOpened(opened);
  const inspectable = canvas.story !== undefined && opened.view !== 'docs';

  return {
    ...props,
    ...canvas,
    layout,
    drawer,
    search,
    regions: regionsFor(layout, { full: canvas.stage.full, inspectable }),
    selected: opened.page?.id ?? opened.entry.id,
    openStory: (id: string) => {
      go({ story: id, view: 'preview' });
      drawer.close();
    },
    openPage: (id: string) => {
      go({ page: id });
      drawer.close();
    },
  };
}

type Bench = ReturnType<typeof useBench>;

export type { Bench, BenchProps };
export { useBench };
