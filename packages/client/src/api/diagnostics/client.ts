import type { RequestContext } from '../../core/client';
import type { DeviceId } from '../../core/ids';
import { type CrashReport, Screen, ScreenRoster } from './schemas';

/** Opt-in crash reporting: post an uncaught client crash to the diagnostics
 * sink, which the server keeps in a bounded ring readable by admins.
 * Best-effort; the caller (an error boundary) swallows any rejection. */
export default function diagnosticsApi(ctx: RequestContext) {
  return {
    crash: (report: CrashReport) => ctx.post('/diagnostics/crash', { body: report }),

    screens: async () => (await ctx.get('/admin/diagnostics/screens', ScreenRoster)).screens,

    /** Throws `KromaApiError` 404 for a screen that is not the caller's or not live, 429 while too
     * many requests are open, and 504 after 5 seconds without an answer. */
    readScreen: (screenId: DeviceId) =>
      ctx.post('/admin/diagnostics/screens/:screenId', Screen, { params: { screenId } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    diagnostics: ReturnType<typeof diagnosticsApi>;
  }
}
