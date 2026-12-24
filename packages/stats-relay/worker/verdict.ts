/** Why a caller may not see the administrator's numbers. */
export interface Refusal {
  ok: false;
  status: 401 | 403 | 503;
  reason: string;
}

export type Verdict = { ok: true; email: string } | Refusal;

export const unauthorized = (reason: string): Refusal => ({ ok: false, status: 401, reason });
