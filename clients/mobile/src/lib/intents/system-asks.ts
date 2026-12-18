import type { AppIntentInvocation } from 'expo-app-intents';
import { latestAsk, type TitleAsk, titleInvocations } from './title-ask';

/** The ask the Swift `ClearWatchedDownloadsIntent` dispatches. */
export const CLEAR_WATCHED = 'clearWatchedDownloads';

/** How the app answers what the system asked of it. */
export interface AskHandlers {
  forget: (invocationId: string) => Promise<void>;
  title: (ask: TitleAsk) => Promise<void>;
  clearWatched: () => void;
}

const asksToClear = ({ name }: AppIntentInvocation) => name === CLEAR_WATCHED;

/** The invocations this app answers, title asks and clear asks alike. */
export function handledInvocations(pending: readonly AppIntentInvocation[]): AppIntentInvocation[] {
  return [...titleInvocations(pending), ...pending.filter(asksToClear)];
}

function newestClears(pending: readonly AppIntentInvocation[]): boolean {
  const newest = handledInvocations(pending).toSorted((a, b) => b.createdAt - a.createdAt)[0];
  return newest !== undefined && asksToClear(newest);
}

/** Takes the handled asks off the queue, then answers the newest one: an ask
 *  made earlier is out of date by the time the app is on screen. */
export async function answerAsks(
  pending: readonly AppIntentInvocation[],
  handlers: AskHandlers,
): Promise<void> {
  const ask = latestAsk(pending);
  const clear = newestClears(pending);
  await Promise.allSettled(handledInvocations(pending).map(({ id }) => handlers.forget(id)));
  if (clear) {
    handlers.clearWatched();
    return;
  }
  if (ask) {
    await handlers.title(ask);
  }
}
