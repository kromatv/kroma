import type { FlagAudience } from '@kromatv/client/flags';
import type { House } from '../viewers/viewer';

/** Gives a feature of the server to everyone, or to nobody. */
export async function switchTo(
  { owner }: House,
  key: string,
  audience: FlagAudience,
): Promise<void> {
  await owner.tell(`/admin/flags/${key}`, { method: 'PUT', body: audience });
}
