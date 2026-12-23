import type { Env } from './env';
import { budgetKey, type DailyBudget, takeDaily } from './limits';

const SEND_PER_ADDRESS_DAY = 50;
const SEND_PER_ORIGIN_DAY = 200;
// Two budgets, because the two kinds of message cost differently to fake: a
// question can be sent by anyone who registered an origin, a delivery only by
// a server a person activated. Questions must never starve deliveries.
const SEND_PER_DAY = 2000;
const ASK_PER_DAY = 500;
const ASK_PER_CALLER_DAY = 10;

/** How many times a day one mailbox may be asked to activate a server. */
export const ASK_PER_ADDRESS_DAY = 3;

/** One message about to leave, as the budgets see it. */
export interface Spending {
  to: string;
  caller: string;
  originKey: string;
  active: boolean;
  now: number;
}

interface Draw extends DailyBudget {
  spent: string;
}

async function firstSpent(env: Env, draws: Draw[], now: number): Promise<string | null> {
  const [draw, ...rest] = draws;
  if (!draw) {
    return null;
  }
  return (await takeDaily(env.COUNTERS, draw, now)) ? firstSpent(env, rest, now) : draw.spent;
}

async function questionDraws(env: Env, { to, caller }: Spending): Promise<Draw[]> {
  const [mailbox, asker] = await Promise.all(
    [to, caller].map((subject) => budgetKey(env.LIMIT_SECRET, subject)),
  );
  return [
    {
      key: `ask-from:${asker}`,
      limit: ASK_PER_CALLER_DAY,
      spent: 'this caller asked enough for today',
    },
    {
      key: `ask-to:${mailbox}`,
      limit: ASK_PER_ADDRESS_DAY,
      spent: 'this address was asked recently',
    },
  ];
}

const relayDraw = (key: string, limit: number): Draw => ({
  key,
  limit,
  spent: 'the relay is over its daily budget',
});

function messageDraws(mailbox: string, { originKey, active }: Spending): Draw[] {
  const address = {
    key: `send:${mailbox}`,
    limit: SEND_PER_ADDRESS_DAY,
    spent: 'too many messages for this address today',
  };
  const origin = {
    key: `send:${originKey}`,
    limit: SEND_PER_ORIGIN_DAY,
    spent: 'this origin sent enough for today',
  };
  return active
    ? [address, origin, relayDraw('send', SEND_PER_DAY)]
    : [address, relayDraw('ask', ASK_PER_DAY)];
}

/**
 * What stops one more message, or `null`. A question first draws on its caller's
 * day and on how often its mailbox may be asked; then every message draws on the
 * mailbox's minute and day, a delivery on its origin's day, and last on the
 * relay's day for that kind of message.
 */
export async function spentBudget(env: Env, spending: Spending): Promise<string | null> {
  const asked = spending.active
    ? null
    : await firstSpent(env, await questionDraws(env, spending), spending.now);
  if (asked) {
    return asked;
  }
  const mailbox = await budgetKey(env.LIMIT_SECRET, spending.to);
  const minute = await env.SEND_ADDR.limit({ key: mailbox });
  return minute.success
    ? firstSpent(env, messageDraws(mailbox, spending), spending.now)
    : 'too many messages for this address';
}
