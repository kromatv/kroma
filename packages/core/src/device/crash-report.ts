import type { CrashReport } from '@kromatv/client/diagnostics';

const LONGEST_MESSAGE = 2000;
const LONGEST_STACK = 16_000;

interface Failure {
  message: string;
  stack?: string | null | undefined;
  /** The components it was thrown under, as React lists them. */
  componentStack?: string | null | undefined;
}

/** The report of `failure` on the app and the device `place` names, cut to what a server takes.
 *  It says nothing of who was using them. */
export function crashReport(
  failure: Failure,
  place: Omit<CrashReport, 'message' | 'stack'>,
): CrashReport {
  const stack = [failure.stack, failure.componentStack].filter(Boolean).join('\n\n');
  return {
    ...place,
    message: failure.message.slice(0, LONGEST_MESSAGE) || 'Unknown error',
    stack: stack.slice(0, LONGEST_STACK),
  };
}
