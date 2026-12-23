import { DayBar } from '#status/components/day-bar.component';
import { DayWords } from '#status/components/day-words.component';
import type { Day } from '#status/lib/days';
import { type Language, useLanguage } from '#status/lib/language.context';
import { TODAY, useChosenDay } from '#status/lib/use-chosen-day.hook';

function told({ t, say }: Language, { from, watched, down }: Day): string {
  const outage = down ? t('day_down', { duration: say.lasting(down) }) : t('day_well');
  return `${say.date(from)}: ${watched ? outage : t('day_blank')}`;
}

export interface DayStripProps {
  name: string;
  days: Day[];
  /** What is said under the days while the reader points at none of them. */
  summary: string;
}

/** Ninety days of one service. Pointing at one, or moving to it with the arrow keys, says how it was. */
export function DayStrip({ name, days, summary }: Readonly<DayStripProps>) {
  const language = useLanguage();
  const { chosen, setChosen, handlers } = useChosenDay();
  const [words = ''] = days.slice(chosen ?? TODAY).map((day) => told(language, day));
  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={language.t('days_label', { name })}
        aria-valuemin={0}
        aria-valuemax={TODAY}
        aria-valuenow={chosen ?? TODAY}
        aria-valuetext={words}
        {...handlers}
        className="flex h-11 rounded-sm"
      >
        {days.map((day, index) => (
          <DayBar
            key={day.from}
            day={day}
            isChosen={index === chosen}
            onPoint={() => setChosen(index)}
          />
        ))}
      </div>
      <DayWords words={chosen === null ? summary : words} isChosen={chosen !== null} />
    </div>
  );
}
