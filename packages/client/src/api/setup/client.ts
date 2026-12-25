import type { RequestContext } from '../../core/client';
import { type SetupAdvance, SetupAnswer, type SetupConfirmed, type SetupLine } from './schemas';

/** The guided setup of the owner who made the server's first account. Every
 * call answers the setup as it stands after it. */
export default function setupApi(ctx: RequestContext) {
  return {
    state: () => ctx.get('/admin/setup', SetupAnswer),

    /** The furthest step reached never goes back. */
    advance: (body: SetupAdvance) => ctx.put('/admin/setup', SetupAnswer, { body }),

    /** What is not done becomes the checklist. */
    end: () => ctx.post('/admin/setup/end', SetupAnswer),

    /** For a step that leaves nothing else behind. */
    confirm: (step: SetupConfirmed) =>
      ctx.post('/admin/setup/confirm/:step', SetupAnswer, { params: { step } }),

    dismiss: (step: SetupLine) =>
      ctx.post('/admin/setup/dismiss/:step', SetupAnswer, { params: { step } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    setup: ReturnType<typeof setupApi>;
  }
}
