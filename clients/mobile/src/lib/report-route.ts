import type { ReportSubjectKind } from '@kromatv/client/reports';

/** The page that reports a problem on a title, showing it under `title`. */
export function reportRoute(kind: ReportSubjectKind, id: string, title: string): string {
  return `/report/${id}?kind=${kind}&title=${encodeURIComponent(title)}`;
}
