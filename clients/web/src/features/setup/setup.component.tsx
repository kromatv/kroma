import { Navigate } from '@tanstack/react-router';
import type { ComponentType } from 'react';
import { SetupPicks } from '#web/features/setup/setup-picks.component';
import { SetupShell } from '#web/features/setup/setup-shell.component';
import {
  openSteps,
  type SetupStart,
  type SetupStep,
  type SetupVisitor,
  stepOpenTo,
} from '#web/features/setup/setup-steps';
import { type ImportMoves, STEP_VIEWS } from '#web/features/setup/step-views';
import { useScanFeed } from '#web/features/setup/use-scan-feed.hook';
import { type ServerOwner, useServerOwner } from '#web/features/setup/use-server-owner.hook';
import { useSetupMoves } from '#web/features/setup/use-setup-moves.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

interface SetupProps {
  step: SetupStep;
  start: SetupStart;
  /** The furthest step the owner has been to. */
  reached: SetupStep;
  onStep: (step: SetupStep) => void;
  onStart: (start: SetupStart) => void;
  onLeave: () => void;
  importStep: ComponentType<ImportMoves>;
}

function SetupFlow(props: Readonly<SetupProps & { visitor: SetupVisitor }>) {
  const { start, reached, visitor, importStep } = props;
  const step = stepOpenTo(props.step, visitor, start);
  const feed = useScanFeed();
  const moves = useSetupMoves({ ...props, step });
  return (
    <SetupShell
      step={step}
      start={start}
      reached={reached}
      open={openSteps({ reached, visitor, start })}
      posters={feed.posters}
      onStep={moves.go}
      onFinishLater={moves.leave}
    >
      {STEP_VIEWS[step]({ ...moves, feed, start, importStep })}
    </SetupShell>
  );
}

const SIGNED_OUT = {
  unknown: 'unknown',
  missing: 'stranger',
  present: 'member',
} as const satisfies Record<ServerOwner, string>;

function useVisitor() {
  const { ready, user } = useAuth();
  const owner = useServerOwner();
  if (!ready) {
    return 'unknown';
  }
  return user ? 'owner' : SIGNED_OUT[owner];
}

/** The guided setup a new owner is led through, one decision per screen. A
 * visitor who is not signed in sees it only on a server nobody owns yet. */
export function Setup(props: Readonly<SetupProps>) {
  const visitor = useVisitor();
  if (visitor === 'unknown') {
    return null;
  }
  if (visitor === 'member') {
    return <Navigate to="/login" replace />;
  }
  return (
    <SetupPicks>
      <SetupFlow {...props} visitor={visitor} />
    </SetupPicks>
  );
}
