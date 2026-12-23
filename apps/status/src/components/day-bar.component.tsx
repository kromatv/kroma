import type { Day } from '#status/lib/days';

const SHORT_SECS = 600;
const LONG_SECS = 3600;

function shareOf({ down }: Day): string {
  if (down >= LONG_SECS) {
    return 'h-full';
  }
  return down < SHORT_SECS ? 'h-1/3' : 'h-2/3';
}

function bars(day: Day) {
  if (!day.watched) {
    return <span className="flex-1 rounded-[2px] bg-white/12" />;
  }
  return (
    <>
      {day.down < LONG_SECS && <span className="min-h-0 flex-1 rounded-[2px] bg-[#5FBF8F]" />}
      {day.down > 0 && <span className={`${shareOf(day)} rounded-[2px] bg-[#F2685C]`} />}
    </>
  );
}

export interface DayBarProps {
  day: Day;
  isChosen: boolean;
  onPoint: () => void;
}

/** One day as a bar: green for the time a service was there, coral from below for an outage. */
export function DayBar({ day, isChosen, onPoint }: Readonly<DayBarProps>) {
  const lift = isChosen ? 'opacity-100 -translate-y-0.5' : 'opacity-85';
  return (
    <span onPointerEnter={onPoint} className="flex min-w-0 flex-1 px-[0.5px] sm:px-px">
      <span
        className={`flex flex-1 flex-col gap-0.5 transition motion-reduce:transition-none ${lift}`}
      >
        {bars(day)}
      </span>
    </span>
  );
}
