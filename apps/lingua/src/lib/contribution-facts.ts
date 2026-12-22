import { counted } from '#site/lib/counted';
import type { Contribution } from '#site/lib/views';

/** What waits in a contribution, in words: `2 changes not sent · 1 change waiting for review`. */
export function waitingIn({ drafts, proposed }: Pick<Contribution, 'drafts' | 'proposed'>): string {
  const parts = [
    drafts > 0 ? `${counted(drafts, 'change')} not sent` : null,
    proposed > 0 ? `${counted(proposed, 'change')} waiting for review` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : 'Nothing waiting';
}
