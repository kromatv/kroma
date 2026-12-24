import { useEffect, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Frost } from '#ui/components/atoms/frost';
import { ProgressRing } from '#ui/components/atoms/progress-ring';
import { EmptyState } from '#ui/components/molecules/empty-state';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { useT } from '#ui/services/i18n';

interface StageOverlayProps {
  /** Already-localized, and the reason the picture is not coming. Wins over
   *  `waiting`: a title that has died is not still loading. */
  error?: string | null;
  /** The line under {@link error}, where there is something to do about it. */
  hint?: string | null;
  waiting?: boolean;
  /** What the spinner tells assistive tech it waits on; plain loading without it. */
  reason?: 'loading' | 'buffering';
}

const SPIN_AFTER_MS = 200;
const DISC = 88;

function useLongWait({ waiting }: { waiting: boolean }): boolean {
  const [long, setLong] = useState(false);
  if (!waiting && long) {
    setLong(false);
  }
  useEffect(() => {
    if (!waiting) {
      return undefined;
    }
    const spin = setTimeout(() => setLong(true), SPIN_AFTER_MS);
    return () => clearTimeout(spin);
  }, [waiting]);
  return long;
}

/** What covers the picture while there is none: the failure across the stage,
 *  or the spinner. Nothing when the film is playing. */
function StageOverlay({ error, hint, waiting = false, reason }: Readonly<StageOverlayProps>) {
  const long = useLongWait({ waiting: waiting && !error });
  const tv = useEntryDefaults().size === 'tv';
  if (error) {
    return (
      <Box fill z={4} center px={tv ? 64 : 24}>
        <EmptyState.Root size={tv ? 'tv' : 'md'} icon="device-tv">
          <EmptyState.Title>{error}</EmptyState.Title>
          {hint ? <EmptyState.Hint>{hint}</EmptyState.Hint> : null}
        </EmptyState.Root>
      </Box>
    );
  }
  return long ? <Spinner reason={reason} /> : null;
}

function Spinner({ reason }: Readonly<Pick<StageOverlayProps, 'reason'>>) {
  const t = useT();
  return (
    <Box fill z={4} center>
      <Frost amount={8}>
        <Box w={DISC} h={DISC} radius="circle" bg="black/50" center>
          <ProgressRing
            indeterminate
            size={48}
            thickness={4}
            track="rgba(255, 255, 255, 0.14)"
            fill="accent"
            label={t(reason === 'buffering' ? 'player.buffering' : 'player.loading')}
          />
        </Box>
      </Frost>
    </Box>
  );
}

export type { StageOverlayProps };
export { StageOverlay };
