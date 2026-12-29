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

// Never stored, so a stolen copy of localStorage is no live session.
function createBearer() {
  let token: string | undefined;
  let heldSince = 0;

  function hold(next: string | undefined): void {
    if (next !== token) {
      heldSince = Date.now();
    }
    token = next;
  }

  function age(): number {
    return token === undefined ? 0 : Date.now() - heldSince;
  }

  return { hold, age, current: () => token };
}

/** One client/server owner keeps credentials and coalesces only its own exchanges. */
export function createSessionScope() {
  const bearer = createBearer();
  let settledExchange: TokenExchange | undefined;

  function sessionToken(): string | undefined {
    return bearer.current();
  }

  /** `KromaClient.setAuthToken` calls this, so one call serves both. */
  function setSessionToken(token: string | undefined): void {
    bearer.hold(token);
    if (settledExchange?.token !== token) {
      settledExchange = undefined;
    }
  }

  /** How long the bearer in use has been held, in milliseconds. */
  function bearerAge(): number {
    return bearer.age();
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
    if (settledExchange === undefined || settledExchange.token !== bearer.current()) {
      return undefined;
    }
    return settledExchange as TokenExchange<U>;
  }

  return {
    sessionToken,
    setSessionToken,
    bearerAge,
    sessionMediaTicket,
    setSessionMediaTicket,
    sharedTokenExchange,
    exchangeUnderway,
    currentExchange,
  };
}
export type SessionScope = ReturnType<typeof createSessionScope>;
