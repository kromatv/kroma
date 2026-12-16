import type { ReportStatus } from '@kromatv/client/reports';
import { useT } from '@kromatv/ui';
import { Pill, PillDot } from '#admin/shared/pills/pill.component';
import { soft, statusMeta } from '#admin/features/reports/report-meta';

/** Where a report stands, as the queue shows it: a dot and a word in the
 *  status's own colour. */
export function ReportStatusPill({ status }: Readonly<{ status: ReportStatus }>) {
  const t = useT();
  const { color, labelKey } = statusMeta(status);
  return (
    <Pill ink={color} bg={soft(color)} leading={<PillDot tone={color} />}>
      {t(labelKey)}
    </Pill>
  );
}
