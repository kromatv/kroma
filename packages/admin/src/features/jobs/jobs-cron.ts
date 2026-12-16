import { intlLocale, type Locale, type Translate } from '@kromatv/i18n';

interface Clock {
  hour: number;
  minute: number;
}

type CronPlan =
  | { kind: 'interval'; unit: 'minute' | 'hour'; count: number }
  | ({ kind: 'daily' } & Clock)
  | ({ kind: 'weekly'; weekday: number } & Clock)
  | ({ kind: 'monthly'; day: number } & Clock);

interface Fields {
  minute: string;
  hour: string;
  day: string;
  weekday: string;
}

interface Language {
  locale: Locale;
  t: Translate;
}

const EVERY_MONTH = /^(\S+)\s+(\S+)\s+(\S+)\s+\*\s+(\S+)$/;
const NUMBER = /^\d{1,2}$/;
const STEP = /^\*\/(\d{1,2})$/;

const SUNDAY = new Date(2000, 0, 2);

const INTERVAL_KEY = {
  minute: 'jobs.runsEveryMinutes',
  hour: 'jobs.runsEveryHours',
} as const;

const STYLES = {
  clock: { hour: '2-digit', minute: '2-digit' },
  weekday: { weekday: 'long' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

const FORMATS = new Map<string, Intl.DateTimeFormat>();

function fieldsOf(expr: string): Fields | null {
  const match = EVERY_MONTH.exec(expr.trim());
  if (!match) {
    return null;
  }
  const [, minute = '', hour = '', day = '', weekday = ''] = match;
  return { minute, hour, day, weekday };
}

function numberIn(field: string, min: number, max: number): number | null {
  const value = NUMBER.test(field) ? Number(field) : Number.NaN;
  return value >= min && value <= max ? value : null;
}

function stepOf(field: string, period: number): number | null {
  if (field === '*') {
    return 1;
  }
  const count = Number(STEP.exec(field)?.[1]);
  return count > 0 && count < period && period % count === 0 ? count : null;
}

function everyDay(fields: Fields): boolean {
  return fields.day === '*' && fields.weekday === '*';
}

function everyFewMinutes(fields: Fields): CronPlan | null {
  const count = stepOf(fields.minute, 60);
  const allHours = fields.hour === '*' && everyDay(fields);
  return count !== null && allHours ? { kind: 'interval', unit: 'minute', count } : null;
}

function everyFewHours(fields: Fields): CronPlan | null {
  const count = stepOf(fields.hour, 24);
  const onTheMinute = numberIn(fields.minute, 0, 59) !== null && everyDay(fields);
  return count !== null && onTheMinute ? { kind: 'interval', unit: 'hour', count } : null;
}

function weekly(weekday: string, clock: Clock): CronPlan | null {
  const day = numberIn(weekday, 0, 7);
  return day === null ? null : { kind: 'weekly', weekday: day % 7, ...clock };
}

function monthly(day: string, clock: Clock): CronPlan | null {
  const date = numberIn(day, 1, 31);
  return date === null ? null : { kind: 'monthly', day: date, ...clock };
}

function onWhichDays(fields: Fields, clock: Clock): CronPlan | null {
  if (fields.weekday !== '*') {
    return fields.day === '*' ? weekly(fields.weekday, clock) : null;
  }
  return fields.day === '*' ? { kind: 'daily', ...clock } : monthly(fields.day, clock);
}

function atATime(fields: Fields): CronPlan | null {
  const hour = numberIn(fields.hour, 0, 23);
  const minute = numberIn(fields.minute, 0, 59);
  if (hour === null || minute === null) {
    return null;
  }
  return onWhichDays(fields, { hour, minute });
}

const READERS = [everyFewMinutes, everyFewHours, atATime] as const;

/** The plan behind a five-field cron expression with every month, or `null`
 *  for any form the console does not say in words: lists, ranges, names, a
 *  seconds field, a macro, a step that leaves an uneven gap. */
export function parseCron(expr: string): CronPlan | null {
  const fields = fieldsOf(expr);
  if (!fields) {
    return null;
  }
  return READERS.map((read) => read(fields)).find((plan) => plan !== null) ?? null;
}

function dateFormat(locale: Locale, style: keyof typeof STYLES): Intl.DateTimeFormat {
  const key = `${locale}:${style}`;
  const cached = FORMATS.get(key);
  if (cached) {
    return cached;
  }
  const made = new Intl.DateTimeFormat(intlLocale(locale), STYLES[style]);
  FORMATS.set(key, made);
  return made;
}

function clockText({ hour, minute }: Clock, locale: Locale): string {
  const at = new Date(SUNDAY);
  at.setHours(hour, minute);
  return dateFormat(locale, 'clock').format(at);
}

function weekdayText(weekday: number, locale: Locale): string {
  const on = new Date(SUNDAY);
  on.setDate(SUNDAY.getDate() + weekday);
  return dateFormat(locale, 'weekday').format(on);
}

function planInWords(plan: CronPlan, { locale, t }: Language): string {
  if (plan.kind === 'interval') {
    return t(INTERVAL_KEY[plan.unit], { count: plan.count });
  }
  const time = clockText(plan, locale);
  if (plan.kind === 'weekly') {
    return t('jobs.runsWeekly', { weekday: weekdayText(plan.weekday, locale), time });
  }
  if (plan.kind === 'monthly') {
    return t('jobs.runsMonthly', { count: plan.day, time });
  }
  return t('jobs.runsDaily', { time });
}

/** A cron expression in the reader's words, `Tous les jours à 04:00`, with the
 *  time of day as the server's clock reads it. `null` where {@link parseCron}
 *  cannot read it, so the caller shows the expression itself. */
export function cronInWords(expr: string, language: Language): string | null {
  const plan = parseCron(expr);
  return plan ? planInWords(plan, language) : null;
}
