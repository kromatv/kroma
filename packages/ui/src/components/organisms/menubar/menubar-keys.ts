import type { TextDirection } from '@kromatv/i18n';

interface BarAt {
  index: number;
  count: number;
  direction: TextDirection;
}

/** Where a key takes the bar from the trigger at `index`: another trigger, the
 *  menu under this one (`open`), or nowhere. The arrows follow the reading
 *  direction and wrap at either end. */
function barStep(key: string, { index, count, direction }: BarAt): number | 'open' | null {
  const ahead = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const behind = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
  const steps: Record<string, number | 'open'> = {
    [ahead]: (index + 1) % count,
    [behind]: (index - 1 + count) % count,
    Home: 0,
    End: count - 1,
    ArrowDown: 'open',
  };
  return steps[key] ?? null;
}

export { barStep };
