import type { Report, ReportCategory, ReportStatus } from '@kromatv/client/reports';

/** What the queue narrows to: a triage state, a category and a search. */
export interface ReportFilter {
  status: ReportStatus | 'all';
  category: ReportCategory | 'all';
  q: string;
}

/** Where the queue opens: the reports still waiting for someone. */
export const WAITING: ReportFilter = { status: 'open', category: 'all', q: '' };

function inBucket(report: Report, { status, category }: ReportFilter): boolean {
  return (
    (status === 'all' || report.status === status) &&
    (category === 'all' || report.category === category)
  );
}

function mentions(report: Report, needle: string): boolean {
  return (
    !needle ||
    report.subjectTitle.toLowerCase().includes(needle) ||
    (report.reportedByName ?? '').toLowerCase().includes(needle)
  );
}

/** The reports a filter keeps, in the order the server listed them. The search
 *  matches the title or the reporter, ignoring case. */
export function matching(reports: readonly Report[], filter: ReportFilter): Report[] {
  const needle = filter.q.trim().toLowerCase();
  return reports.filter((report) => inBucket(report, filter) && mentions(report, needle));
}
