import { ReportCategory } from '@kromatv/client/reports';
import { ChoiceList } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';

/** Every kind of problem a title can have, one of them picked. */
export function ProblemKinds({
  value,
  onValueChange,
}: Readonly<{ value: ReportCategory | null; onValueChange: (kind: ReportCategory) => void }>) {
  const t = useT();
  return (
    <ChoiceList.Root
      label={t('report.category')}
      value={value}
      onValueChange={(kind) => onValueChange(ReportCategory.parse(kind))}
    >
      {ReportCategory.options.map((kind) => (
        <ChoiceList.Item key={kind} value={kind}>
          <ChoiceList.Label>{t(`report.category.${kind}`)}</ChoiceList.Label>
          <ChoiceList.Hint>{t(`report.category.${kind}Hint`)}</ChoiceList.Hint>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}
