import { intlLocale } from '@kromatv/i18n';
import { Choice } from '#site/components/choice.component';
import { getLocale } from '#site/lib/i18n';
import type { Every } from '#site/lib/plus-plans';
import { m } from '#site/paraglide/messages';

export interface PlusPayProps {
  every: Every;
  /** The part of twelve months that paying by the year saves. */
  saving: number;
  onChoose: (every: Every) => void;
}

/** Asks whether the plans are paid by the year or by the month. */
export function PlusPay({ every, saving, onChoose }: Readonly<PlusPayProps>) {
  const written = new Intl.NumberFormat(intlLocale(getLocale()), { style: 'percent' });
  return (
    <div className="mt-12 mb-8 flex flex-col items-center gap-4">
      <Choice
        name={m.plus_pay_name()}
        options={[
          { value: 'year', label: m.plus_pay_yearly() },
          { value: 'month', label: m.plus_pay_monthly() },
        ]}
        value={every}
        onChoose={onChoose}
      />
      <p className="text-pretty text-center font-medium text-muted">
        {m.plus_pay_saving({ share: written.format(Math.floor(saving * 100) / 100) })}
      </p>
    </div>
  );
}
