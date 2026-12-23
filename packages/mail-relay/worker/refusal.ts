import type { Context } from 'hono';

/** Why a call goes no further, as the caller hears it. */
export interface Refusal {
  status: 400 | 401 | 403 | 404 | 410 | 422 | 429 | 502 | 503;
  error: string;
}

export const refusal = (status: Refusal['status'], error: string): Refusal => ({ status, error });

export const refuse = (c: Context, { status, error }: Refusal) => c.json({ error }, status);
