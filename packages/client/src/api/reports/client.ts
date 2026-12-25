import type { RequestContext } from '../../core/client';
import type { ReportId } from './ids';
import { type CreateReportBody, Report, type ReportQuery, ReportsView } from './schemas';

/** Problem reports (the "signaler un probleme" flow): any user files one on a
 * movie / show / episode; `reports.manage` holders triage the queue. */
export default function reportsApi(ctx: RequestContext) {
  return {
    /** Rejects with a 404 when the title is unknown. */
    create: (body: CreateReportBody) => ctx.post('/reports', Report, { body }),

    mine: () => ctx.get('/reports/mine', Report.array()),

    list: (query?: ReportQuery) => ctx.get('/admin/reports', ReportsView, { query }),

    resolve: (id: ReportId) => ctx.post('/admin/reports/:id/resolve', Report, { params: { id } }),

    dismiss: (id: ReportId) => ctx.post('/admin/reports/:id/dismiss', Report, { params: { id } }),

    reopen: (id: ReportId) => ctx.post('/admin/reports/:id/reopen', Report, { params: { id } }),

    delete: (id: ReportId) => ctx.delete('/admin/reports/:id', { params: { id } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    reports: ReturnType<typeof reportsApi>;
  }
}
