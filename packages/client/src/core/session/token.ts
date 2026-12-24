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
  // The short-lived bearer obtained by exchanging the access token. Kept in
  // memory only (never persisted) so a stolen localStorage dump can't be
  // replayed as a live session.
  let memorySessionToken: string | undefined;
  let settledExchange: TokenExchange | undefined;

  /** The current in-memory session bearer, or undefined when not (yet) exchanged. */
  function sessionToken(): string | undefined {
    return memorySessionToken;
  }

  /** Set (or clear, with `undefined`) the in-memory session bearer.
   *  `KromaClient.setAuthToken` calls this, so one call serves both. */
  function setSessionToken(token: string | undefined): void {
    memorySessionToken = token;
    if (settledExchange?.token !== token) {
      settledExchange = undefined;
    }
  }

  let memoryMediaTicket: string | undefined;

  /** The media ticket the last sign-in answered with. Owned with the bearer, so
   *  unrelated clients and servers cannot inherit it. */
  function sessionMediaTicket(): string | undefined {
    return memoryMediaTicket;
  }

  /** Set (or clear, with `undefined`) this owner's media ticket. The transport
   * updates it automatically; sign-in probes pass it explicitly to the active owner. */
  function setSessionMediaTicket(ticket: string | undefined): void {
    memoryMediaTicket = ticket;
  }

  const inflight = createInflightExchange();

  /** Run `exchange` unless one for the same `accessToken` is already in flight, in
   * which case share it: another account's answer is never handed over. Only
   * for the no-PIN boot/refresh exchange (a PIN-gated switch-in is a distinct user
   * action and must not coalesce with the ambient boot exchange). */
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

  /** Settles with the exchange that is under way, whatever it answers, and is
   * undefined when none is. */
  function exchangeUnderway(): Promise<unknown> | undefined {
    return inflight.current()?.answer.catch(() => undefined);
  }

  /** The last shared exchange's answer, while the bearer it minted is still the
   * one in use: a second boot step reuses it instead of asking the server again.
   * A refresh after a 401 calls `sharedTokenExchange`, which always asks. */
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
