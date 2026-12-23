import { DayStrip } from '#status/components/day-strip.component';
import { StateMark } from '#status/components/state-mark.component';
import { daysOf, uptime } from '#status/lib/days';
import { type Language, useLanguage } from '#status/lib/language.context';
import type { ServicePicture } from '#status/lib/picture';

function summaryOf({ t, say }: Language, service: ServicePicture): string {
  const share = uptime(service);
  const since = service.watched[0]?.from;
  return share === null || since === undefined
    ? t('day_blank')
    : t('there', { share: say.share(share), date: say.date(since) });
}

export interface ServiceRowProps {
  service: ServicePicture;
  now: number;
}

/** One service: what it is for, how it is, and its ninety days. */
export function ServiceRow({ service, now }: Readonly<ServiceRowProps>) {
  const language = useLanguage();
  const { t } = language;
  const name = t(`service_${service.id}_name`);
  return (
    <li className="grid gap-x-16 gap-y-6 border-t border-border py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <div>
        <div className="flex items-baseline justify-between gap-6">
          <h3 className="text-xl font-bold tracking-tight">{name}</h3>
          <StateMark state={service.state} />
        </div>
        <p className="mt-2 max-w-[30rem] text-pretty text-[0.95rem] leading-relaxed text-muted">
          {t(`service_${service.id}_about`)}
        </p>
      </div>
      <DayStrip name={name} days={daysOf(service, now)} summary={summaryOf(language, service)} />
    </li>
  );
}
