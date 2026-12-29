import { forgetShell, isAppServed } from '#web/shared/lib/device/app-shell';
import { tryStorage } from '#web/shared/lib/device/try-storage';

const STARTED = 'kroma.started-again';
const RUNS = 'kroma.runs-build';
const ROUTER_RELOADED = 'tanstack_router_reload:';
const PART = /dynamically imported module|importing a module script|unable to preload css/i;
const ONCE_MS = 60_000;
const NEXT_TRY_MS = 1000;

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Whether `error` says that a part of the app could not be fetched: a newer
 *  build took its place on the server, or no server answered. */
export function isMissingPart(error: unknown): boolean {
  return error instanceof Error && PART.test(error.message);
}

/** Has the router leave a part it cannot fetch to the error page. It would load
 *  the page again at once, while the server may still be away. */
export function keepRouterFromReloading({ payload }: VitePreloadErrorEvent): void {
  tryStorage(() => sessionStorage.setItem(`${ROUTER_RELOADED}${payload.message}`, '1'));
}

/** Takes note of the build this tab runs. One that came back on another build
 *  may start again at once. */
export function noteBuild(build: string): void {
  tryStorage(() => {
    if (sessionStorage.getItem(RUNS) !== build) {
      sessionStorage.setItem(RUNS, build);
      sessionStorage.removeItem(STARTED);
    }
  });
}

/** Takes note that this tab tries once more. */
export function noteStart(): void {
  tryStorage(() => sessionStorage.setItem(STARTED, String(Date.now())));
}

/** Whether this tab tried once more a moment ago, or cannot remember that. What
 *  this browser keeps may be what it tripped over, so such a start reads none of
 *  it. */
export function justStarted(): boolean {
  const started = tryStorage(() => Number(sessionStorage.getItem(STARTED)));
  return started === null || Date.now() - started < ONCE_MS;
}

const isAnswering = () => isAppServed().catch(() => false);

/** Starts the app again from the build the server serves now. */
export async function startAgain(): Promise<void> {
  noteStart();
  await forgetShell().catch(() => undefined);
  location.reload();
}

async function untilAnswered(signal: AbortSignal): Promise<void> {
  await later(NEXT_TRY_MS);
  if (!signal.aborted && !(await isAnswering())) {
    await untilAnswered(signal);
  }
}

/** Waits until the server answers, or `signal` ends the wait, and answers whether
 *  to try again. Not when it answered all along and this tab just tried: what is
 *  missing stays missing. */
export async function waitForServer(signal: AbortSignal): Promise<boolean> {
  if (await isAnswering()) {
    return !justStarted();
  }
  await untilAnswered(signal);
  return true;
}

/** Fails with `error`, or never settles when it says that a part of the app is
 *  missing and starting again brings it: what waits for the part goes on showing
 *  that it loads. For the part of a page being opened, not one fetched ahead. */
export async function orStartAgain(error: unknown): Promise<never> {
  const page = location.href;
  const isWorthIt = isMissingPart(error) && (await waitForServer(new AbortController().signal));
  if (!isWorthIt || location.href !== page) {
    throw error;
  }
  await startAgain();
  return new Promise<never>(() => undefined);
}
