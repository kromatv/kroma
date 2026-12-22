import type { IconName } from '@kromatv/ui/kit';

/** One row of the title menu. Its `id` holds still while its label changes,
 * so a row the server relabels keeps the focus. */
export interface TitleAction {
  id: string;
  icon: IconName;
  label: string;
  run: () => void;
}
