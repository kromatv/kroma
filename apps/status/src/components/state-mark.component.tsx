import {
  IconCircleCheckFilled,
  IconCircleXFilled,
  IconHelpCircleFilled,
} from '@tabler/icons-react';
import { useLanguage } from '#status/lib/language.context';
import type { State } from '#status/lib/picture';

const MARKS = {
  well: { Icon: IconCircleCheckFilled, color: 'text-[#5FBF8F]' },
  down: { Icon: IconCircleXFilled, color: 'text-[#F2685C]' },
  unknown: { Icon: IconHelpCircleFilled, color: 'text-dim' },
} as const;

export interface StateMarkProps {
  state: State;
}

/** How a service is right now, as a mark and a word. */
export function StateMark({ state }: Readonly<StateMarkProps>) {
  const { t } = useLanguage();
  const { Icon, color } = MARKS[state];
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.95rem] font-semibold">
      <Icon size={20} aria-hidden className={color} />
      {t(`state_${state}`)}
    </span>
  );
}
