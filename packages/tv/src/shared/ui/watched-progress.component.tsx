import { useT } from '@kromatv/ui';
import { Progress, type ProgressProps } from '@kromatv/ui/kit';

interface WatchedProgressProps extends Omit<ProgressProps, 'label' | 'value'> {
  /** How much of it was seen, 0..1. */
  share: number;
}

/** A bar for how far the viewer is in something, named "40% watched". */
export function WatchedProgress({ share, ...bar }: Readonly<WatchedProgressProps>) {
  const t = useT();
  return (
    <Progress
      {...bar}
      label={t('content.progressWatched', { percent: Math.round(share * 100) })}
      value={share}
    />
  );
}
