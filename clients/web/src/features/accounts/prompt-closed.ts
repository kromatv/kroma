const CLOSED = new Set(['NotAllowedError', 'AbortError']);

/** Whether a passkey ceremony failed because the person closed its prompt. */
export function isPromptClosed(reason: unknown): boolean {
  return reason instanceof DOMException && CLOSED.has(reason.name);
}
