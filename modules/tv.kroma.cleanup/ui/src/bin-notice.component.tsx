import { useT } from '@kromatv/module-sdk';
import { Button, Callout } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { BinProblem, BinState } from './api.gen';
import { BinDialog } from './bin-dialog.component';
import { useBinProblem } from './use-bin-problem.hook';

const TONE = {
  notChosen: 'accent',
  opening: 'accent',
  inLibrary: 'danger',
  unreachable: 'danger',
} as const satisfies Record<BinProblem, 'accent' | 'danger'>;

/** Why nothing can be removed for now, with the way to choose another bin. */
export function BinNotice({ bin }: Readonly<{ bin: BinState }>) {
  const t = useT();
  const problem = useBinProblem(bin);
  const [choosing, setChoosing] = useState(false);
  if (!problem) {
    return null;
  }
  return (
    <>
      <Callout.Root tone={TONE[bin.problem ?? 'opening']} icon="alert-triangle">
        <Callout.Title>{problem}</Callout.Title>
        <Callout.Actions>
          <Button
            size="sm"
            variant="glass"
            label={t('cleanup.chooseBin')}
            onPress={() => setChoosing(true)}
          />
        </Callout.Actions>
      </Callout.Root>
      {choosing ? <BinDialog bin={bin} onClose={() => setChoosing(false)} /> : null}
    </>
  );
}
