import type { SetupAnswer, SetupLine } from '@kromatv/client/setup';
import { useAdminHost, useCap } from '@kromatv/module-sdk';
import { useQuery, useQueryClient } from '@tanstack/react-query';

/** The cache entry every screen reads the owner's setup from. */
export const SETUP_STATE_QUERY = ['setup', 'state'] as const;

/** The setup the checklist is drawn from, none when no line is left, and the
 *  press that takes a line off it for good. Only an account that manages the
 *  server asks: the setup leads its owner and nobody else. */
export function useSetupChecklist() {
  const { client } = useAdminHost();
  const queries = useQueryClient();
  const manages = useCap('settings.manage');
  const setup = useQuery({
    queryKey: SETUP_STATE_QUERY,
    queryFn: () => client.setup.state(),
    enabled: manages,
  }).data?.setup;
  const answered = (answer: SetupAnswer) => {
    queries.setQueryData(SETUP_STATE_QUERY, answer);
  };
  const dismiss = (line: SetupLine) => client.setup.dismiss(line).then(answered, () => undefined);
  return { setup: setup?.checklist.length ? setup : null, dismiss };
}
