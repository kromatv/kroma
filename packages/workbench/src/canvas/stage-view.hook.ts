import { useThemeControls } from '@kromatv/ui/kit';
import type { ColorToken } from '@kromatv/ui/tokens';
import { useCallback, useState } from 'react';
import type { Story } from '../story/story';
import type { ViewportName } from '../story/viewport';
import { PREVIEW_THEMES } from '../themes';

function usePreviewTheme() {
  const { applyTheme } = useThemeControls();
  const [theme, setTheme] = useState('kroma');

  // The state change is also the re-render that makes every style re-resolve.
  const pickTheme = useCallback(
    (next: string) => {
      const chosen = PREVIEW_THEMES.find((candidate) => candidate.id === next);
      if (chosen) {
        applyTheme(chosen.theme, chosen.light);
        setTheme(chosen.id);
      }
    },
    [applyTheme],
  );

  return { theme, pickTheme };
}

function useFrame(story: Story | undefined) {
  const [viewport, setViewport] = useState<ViewportName>('fit');
  const [rotate, setRotate] = useState(false);
  const pickViewport = useCallback((next: ViewportName) => {
    setViewport(next);
    setRotate(false);
  }, []);

  const [framed, setFramed] = useState(story?.id);
  if (framed !== story?.id) {
    setFramed(story?.id);
    pickViewport(story?.viewport ?? 'fit');
  }

  return { viewport, rotate, setRotate, pickViewport };
}

/** The lenses the toolbar sets and the canvas reads: the frame, the surface, the
 * theme, and whether the canvas has the whole window. */
function useStageView(story: Story | undefined) {
  const frame = useFrame(story);
  const preview = usePreviewTheme();
  const [surface, setSurface] = useState<ColorToken>('bg');
  const [full, setFull] = useState(false);
  return { ...frame, ...preview, surface, setSurface, full, setFull };
}

type StageView = ReturnType<typeof useStageView>;

export type { StageView };
export { useStageView };
