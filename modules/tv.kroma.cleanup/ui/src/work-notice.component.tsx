import { useT } from '@kromatv/module-sdk';
import { Button, Callout, Spinner } from '@kromatv/ui/kit';
import { isUnderWay } from './removal-text';
import { useLiveRemovals } from './use-live-removals.hook';

interface WorkNoticeProps {
  asked: readonly number[];
  onHistory: () => void;
}

/** How far the removals have come, then what stayed of those just `asked`. */
export function WorkNotice({ asked, onHistory }: Readonly<WorkNoticeProps>) {
  const removals = useLiveRemovals();
  const left = removals.filter(isUnderWay).length;
  if (left > 0) {
    return <UnderWay left={left} />;
  }
  const settled = removals.filter(({ id }) => asked.includes(id));
  const stayed = settled.filter(({ state }) => state === 'stayed').length;
  const failed = settled.filter(({ state }) => state === 'failed').length;
  return stayed + failed > 0 ? (
    <Remained stayed={stayed} failed={failed} onHistory={onHistory} />
  ) : null;
}

function UnderWay({ left }: Readonly<{ left: number }>) {
  const t = useT();
  return (
    <Callout.Root tone="accent">
      <Callout.Media>
        <Spinner size={18} />
      </Callout.Media>
      <Callout.Title>{t('cleanup.underWay', { count: left })}</Callout.Title>
    </Callout.Root>
  );
}

interface RemainedProps extends Pick<WorkNoticeProps, 'onHistory'> {
  stayed: number;
  failed: number;
}

function Remained({ stayed, failed, onHistory }: Readonly<RemainedProps>) {
  const t = useT();
  return (
    <Callout.Root tone={failed > 0 ? 'danger' : 'accent'} icon="info-circle">
      {failed > 0 ? <Callout.Title>{t('cleanup.failed', { count: failed })}</Callout.Title> : null}
      {stayed > 0 ? <Callout.Title>{t('cleanup.stayed', { count: stayed })}</Callout.Title> : null}
      <Callout.Actions>
        <Button size="sm" variant="glass" label={t('cleanup.tab.history')} onPress={onHistory} />
      </Callout.Actions>
    </Callout.Root>
  );
}
