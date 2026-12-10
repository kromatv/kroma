import { Report, type ReportCategory, type ReportStatus } from '@kromatv/client/reports';

interface Filed {
  id: string;
  title: string;
  category?: ReportCategory;
  status?: ReportStatus;
  by?: string | null;
  kind?: 'movie' | 'show' | 'episode';
  message?: string | null;
}

/** A report as the queue lists it: an open metadata report on a movie, filed
 *  by Ana, unless told otherwise. */
export function filed({ id, title, category, status, by, kind, message }: Filed): Report {
  return Report.parse({
    id,
    subjectKind: kind ?? 'movie',
    subjectId: `${id}-title`,
    subjectTitle: title,
    category: category ?? 'metadata',
    message: message ?? null,
    status: status ?? 'open',
    reportedBy: null,
    reportedByName: by === undefined ? 'Ana' : by,
    resolvedBy: null,
    resolvedAt: null,
    createdAt: 1_765_000_000_000,
    updatedAt: 1_765_000_000_000,
  });
}
