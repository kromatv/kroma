/** The shape returned by a session-token exchange (`accounts.exchangeToken`). */
export interface TokenExchange<U = unknown> {
  token: string;
  mediaTicket?: string;
  user: U;
}

interface Exchanging {
  accessToken: string;
  answer: Promise<TokenExchange>;
}

function createInflightExchange() {
  let current: Exchanging | null = null;

  function start(exchanging: Exchanging): void {
    current = exchanging;
  }

  function end(answer: Promise<TokenExchange>): void {
    if (current?.answer === answer) {
      current = null;
    }
  }

  return { start, end, current: () => current };
}

/** One client/server owner keeps credentials and coalesces only its own exchanges. */
export function createSessionScope() {
  // Never stored, so a stolen copy of localStorage is no live session.
  let memorySessionToken: string | undefined;
  let settledExchange: TokenExchange | undefined;

  function sessionToken(): string | undefined {
    return memorySessionToken;
  }

  /** `KromaClient.setAuthToken` calls this, so one call serves both. */
  function setSessionToken(token: string | undefined): void {
    memorySessionToken = token;
    if (settledExchange?.token !== token) {
      settledExchange = undefined;
    }
  }

  let memoryMediaTicket: string | undefined;

  /** Kept with the bearer, so another client or server cannot inherit it. */
  function sessionMediaTicket(): string | undefined {
    return memoryMediaTicket;
  }

  /** The transport keeps it up to date; a sign-in probe passes it on itself. */
  function setSessionMediaTicket(ticket: string | undefined): void {
    memoryMediaTicket = ticket;
  }

  const inflight = createInflightExchange();

  /** Shares an exchange in flight for the same `accessToken`. Not for one with a PIN, which is an
   * action of its own. */
  function sharedTokenExchange<U>(
    accessToken: string,
    exchange: () => Promise<TokenExchange<U>>,
  ): Promise<TokenExchange<U>> {
    const underway = inflight.current();
    if (underway?.accessToken === accessToken) {
      return underway.answer as Promise<TokenExchange<U>>;
    }
    const p = exchange()
      .then((result) => {
        settledExchange = result;
        return result;
      })
      .finally(() => inflight.end(p));
    inflight.start({ accessToken, answer: p });
    return p;
  }

  /** Settles with the exchange that is under way, whatever it answers. */
  function exchangeUnderway(): Promise<unknown> | undefined {
    return inflight.current()?.answer.catch(() => undefined);
  }

  /** Reused while its bearer is the one in use. A refresh after a 401 always asks again. */
  function currentExchange<U>(): TokenExchange<U> | undefined {
    if (settledExchange === undefined || settledExchange.token !== memorySessionToken) {
      return undefined;
    }
    return settledExchange as TokenExchange<U>;
  }

  return {
    sessionToken,
    setSessionToken,
    sessionMediaTicket,
    setSessionMediaTicket,
    sharedTokenExchange,
    exchangeUnderway,
    currentExchange,
  };
}
export type SessionScope = ReturnType<typeof createSessionScope>;
