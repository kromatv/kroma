/** What a module author relies on the declarations for: a kit icon name is a
 *  checked literal, a client id is branded, the SDK's hooks are typed, and so is
 *  each domain of the client a page reads the core through. */
export const TYPES_PROBE = `import type { RequestId } from '@kromatv/client/requests';
import type { IconName } from '@kromatv/ui/kit';
import type { KromaClient, useFetch } from '@kromatv/sdk';

export const icon: IconName = 'download';
// @ts-expect-error a name the icon set does not have
export const missing: IconName = 'no-such-icon';
// @ts-expect-error a bare string is not a RequestId
export const id: RequestId = 'r1';
export type Fetch = typeof useFetch;
type Libraries = Awaited<ReturnType<KromaClient['library']['list']>>['libraries'];
export const count = (libraries: Libraries): number => libraries[0]?.itemCount ?? 0;
`;

/** What a module author relies on the message types for: a key of the
 *  module's own `locales/` is checked with its variables, and so is one of
 *  the app's. */
export const MESSAGES_PROBE = `import { useT } from '@kromatv/sdk';

export function useProbe(): string[] {
  const t = useT();
  return [
    t('page.hello', { answer: 'yes' }),
    t('common.cancel'),
    // @ts-expect-error not a message of this module, nor of the app
    t('page.helo'),
    // @ts-expect-error the message takes an answer
    t('page.hello'),
  ];
}
`;
