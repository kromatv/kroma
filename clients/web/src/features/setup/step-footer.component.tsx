import { GuidedFlow } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

/** The way back from a step, and in `children` the ways forward. */
export function StepFooter({
  onBack,
  children,
}: Readonly<{ onBack: () => void; children: ReactNode }>) {
  return (
    <GuidedFlow.Footer>
      <GuidedFlow.Previous onPress={onBack} />
      <GuidedFlow.Actions>{children}</GuidedFlow.Actions>
    </GuidedFlow.Footer>
  );
}
