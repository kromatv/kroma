import { useFormat, useT } from '@kromatv/module-sdk';
import { Callout, SelectionBar, useConfirm } from '@kromatv/ui/kit';
import { useBin, useRemove } from './api.gen';
import { freedBy, heldBy } from './proposal-groups';
import { amountOf } from './title-text';
import { useRefresh } from './use-refresh.hook';
import type { Selection } from './use-selection.hook';

interface RemovalBarProps {
  selection: Selection;
  held: boolean;
  onAsked: (removals: readonly number[]) => void;
}

/** What was chosen, how much space it frees, and the button that removes it. */
export function RemovalBar({ selection, held, onAsked }: Readonly<RemovalBarProps>) {
  const t = useT();
  const fmt = useFormat();
  const { ask, busy, error } = useRemoval(selection, onAsked);
  const { chosen, clear } = selection;
  const amount = [amountOf(t, chosen), fmt.bytes(freedBy(chosen))].join(' · ');
  return (
    <>
      {error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{error}</Callout.Title>
        </Callout.Root>
      ) : null}
      <SelectionBar.Root count={chosen.length} onClear={clear} label={t('cleanup.selection')}>
        <SelectionBar.Clear label={t('cleanup.deselect')} />
        <SelectionBar.Status>{amount}</SelectionBar.Status>
        <SelectionBar.Actions label={t('cleanup.selection')}>
          <SelectionBar.Item
            icon="trash"
            tone="danger"
            label={t('cleanup.remove')}
            disabled={held}
            loading={busy}
            onPress={() => void ask()}
          />
        </SelectionBar.Actions>
      </SelectionBar.Root>
    </>
  );
}

function useQuestion({ chosen }: Selection) {
  const t = useT();
  const fmt = useFormat();
  const confirm = useConfirm();
  const { days } = useBin();
  const what = amountOf(t, chosen);
  const freed = t('cleanup.confirmBody', { size: fmt.bytes(freedBy(chosen)), count: days });
  const kept = heldBy(chosen);
  return () =>
    confirm({
      title: t('cleanup.confirmTitle', { what }),
      message: kept > 0 ? `${freed} ${t('cleanup.held', { size: fmt.bytes(kept) })}` : freed,
      confirmLabel: t('cleanup.remove'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
}

function useRemoval(selection: Selection, onAsked: RemovalBarProps['onAsked']) {
  const question = useQuestion(selection);
  const { run, busy, error } = useRemove();
  const refresh = useRefresh();
  const ask = async () => {
    if (!(await question())) {
      return;
    }
    const asked = await run({ items: selection.chosen.map(({ title }) => title.item) });
    if (asked) {
      onAsked(asked);
      selection.clear();
      await refresh();
    }
  };
  return { ask, busy, error };
}
