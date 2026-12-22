import type { Watcher } from '@kromatv/client/together';
import type { Translate } from '@kromatv/i18n';

/** The line that names who watches in a room: the first one or two of
 *  `people`, or the first and how many others. Nothing for nobody. */
export function whoWatches(t: Translate, [first, second, ...rest]: readonly Watcher[]): string {
  if (!first) {
    return '';
  }
  if (!second) {
    return t('together.whoWatches.one', { name: first.name });
  }
  if (rest.length === 0) {
    return t('together.whoWatches.two', { first: first.name, second: second.name });
  }
  return t('together.whoWatches.more', { name: first.name, count: rest.length + 1 });
}
