import type { ScoredReleaseView } from '@kromatv/client/requests';
import { Box, Divider, Focusable, sv, useBreakpoint } from '@kromatv/ui/kit';
import { useState } from 'react';
import { GrabButton } from './grab-button.component';
import { ScoreBreakdown } from './release-breakdown.component';
import { StackedFace, WideFace } from './release-face.component';

const hit = sv({
  base: { fill: true, ':hover': { bg: 'tint/4' } },
});

/** What a card needs to offer its grab button. */
export interface GrabActions {
  canGrab: boolean;
  busy: boolean;
  onGrab: (release: ScoredReleaseView) => void;
}

export function ReleaseCard({
  release,
  picked,
  canGrab,
  busy,
  onGrab,
}: Readonly<GrabActions & { release: ScoredReleaseView; picked: boolean }>) {
  const [open, setOpen] = useState(false);
  const Face = useBreakpoint() === 'base' ? StackedFace : WideFace;
  const edge = open ? 'borderStrong' : 'border';
  const button =
    canGrab && release.grabbable ? (
      <GrabButton release={release} picked={picked} busy={busy} block onGrab={onGrab} />
    ) : null;
  return (
    <Box radius="lg" border={picked ? 'accent/40' : edge} bg="tint/3" overflow="hidden">
      <Box>
        <Focusable
          sv={hit}
          label={release.title}
          expanded={open}
          ring="inside"
          onPress={() => setOpen((was) => !was)}
        />
        <Face release={release} open={open} button={button} />
      </Box>
      {open ? <Unfolded release={release} /> : null}
    </Box>
  );
}

function Unfolded({ release }: Readonly<{ release: ScoredReleaseView }>) {
  return (
    <>
      <Divider spacing={0} />
      <ScoreBreakdown release={release} />
    </>
  );
}
