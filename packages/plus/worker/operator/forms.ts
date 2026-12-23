import { z } from 'zod';
import { Share } from '../billing/give-back';
import { PlanId } from '../plans';
import type { Hold } from '../standing';

const MEGABIT = 1_000_000;
const MAX_MEGABITS = 1000;

const text = z.string().trim().max(500);

/** The form that gives a licence. An empty `until` gives it for life. */
export const GrantForm = z
  .object({ plan: PlanId, note: text, until: z.union([z.literal(''), z.iso.date()]) })
  .transform(({ plan, note, until }) => ({
    plan,
    note,
    paidUntil: until === '' ? null : Date.parse(until) / 1000,
  }));

/** The form that takes a name back from the licence that has it. */
export const TakeBackForm = z.object({ name: z.string().max(63) });

/** The form that pays a buyer back. */
export const GiveBackForm = z.object({ share: Share });

/** The form that slows, blocks or lets go of a licence. A hold needs a reason: the server's
 *  administrator reads it. */
export const HoldForm = z
  .discriminatedUnion('act', [
    z.object({
      act: z.literal('slow'),
      megabits: z.coerce.number().positive().max(MAX_MEGABITS),
      reason: text.min(1),
    }),
    z.object({ act: z.literal('block'), reason: text.min(1) }),
    z.object({ act: z.literal('release') }),
  ])
  .transform((form): Hold | null => {
    if (form.act === 'slow') {
      return { kind: 'slowed', bps: Math.round(form.megabits * MEGABIT), reason: form.reason };
    }
    return form.act === 'block' ? { kind: 'blocked', reason: form.reason } : null;
  });
