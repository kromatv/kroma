import type { ReportProps } from '#web/features/catalog/detail/report/report-panel.component';
import { dialogOnDemand } from '#web/shared/ui/dialog/dialog-on-demand';

/** Asks what is wrong with a film, a show or an episode and files the report.
 * `await ReportDialog.call(...)` resolves when it is closed, sent or not. */
export const ReportDialog = dialogOnDemand<ReportProps>(() =>
  import('./report/report-panel.component').then((panel) => panel.ReportPanel),
);
