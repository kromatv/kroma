import { Band } from '#status/components/band.component';
import { type Language, useLanguage } from '#status/lib/language.context';
import { type Outage, outages } from '#status/lib/outages';
import type { Picture } from '#status/lib/picture';

function when({ t, say }: Language, { from, to }: Outage): string {
  if (to === null) {
    return t('outage_still', { time: say.time(from) });
  }
  const times = t('outage_times', { from: say.time(from), to: say.time(to) });
  return `${times} (${say.lasting(to - from)})`;
}

const firstWatched = ({ services, now }: Picture) =>
  Math.min(now, ...services.flatMap(({ watched }) => watched.slice(0, 1).map(({ from }) => from)));

export interface OutageListProps {
  picture: Picture;
}

/** Every outage the watchers remember, the latest first. */
export function OutageList({ picture }: Readonly<OutageListProps>) {
  const language = useLanguage();
  const { t, say } = language;
  const all = outages(picture);
  return (
    <Band
      title={t('outages_title')}
      lead={all.length ? undefined : t('outages_none', { date: say.date(firstWatched(picture)) })}
    >
      <ul>
        {all.map((outage) => (
          <li
            key={outage.from}
            className="grid gap-x-16 gap-y-1 border-t border-border py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]"
          >
            <span className="font-semibold">{say.date(outage.from)}</span>
            <span>
              {say.names(outage.services.map((id) => t(`service_${id}_name`)))}
              <span className="block text-[0.95rem] text-muted">{when(language, outage)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Band>
  );
}
