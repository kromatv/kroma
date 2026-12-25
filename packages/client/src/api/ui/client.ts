import type { RequestContext } from '../../core/client';
import {
  type ActionTitle,
  ActionOutcome,
  type ContributedAction,
  ContributedActions,
} from './schemas';

/** The menu entries modules add to the app's own screens, which the core draws
 * and runs for them. */
export default function uiApi(ctx: RequestContext) {
  return {
    /** Asked once a session. Filter by `slot` and `when.kind`. */
    actions: () => ctx.get('/ui/actions', ContributedActions),

    /** Rejects with a 403 when the viewer may not, a 404 when the action or the title is gone, a
     * 422 for a kind of title it does not run on, and a 502 when the module failed. */
    run: (action: Pick<ContributedAction, 'module' | 'id' | 'slot'>, title: ActionTitle) =>
      ctx.post('/ui/actions/:module/:id', ActionOutcome, {
        params: { module: action.module, id: action.id },
        body: { slot: action.slot, kind: title.kind, id: title.id },
      }),
  };
}

declare module '../../core/client' {
  interface Domains {
    ui: ReturnType<typeof uiApi>;
  }
}
