import { useAddEngine, useEnabledEngines, useT } from '@kromatv/module-sdk';
import { useTorrentsApi } from './api.hook';
import { clientBody, UNCHANGED } from './client-fields';

/** Adds a client of any enabled engine, turned on. `add` answers whether one
 *  was added. */
export function useClientAdd() {
  const t = useT();
  const addEngine = useAddEngine();
  const torrents = useTorrentsApi();
  const engines = useEnabledEngines('tv.kroma.torrents/client');
  const add = () =>
    addEngine({
      engines,
      title: t('dlclients.addTitle'),
      onSubmit: async (kind, values) => {
        await torrents.createClient({ ...UNCHANGED, ...clientBody(values), kind, enabled: true });
      },
    });
  return { canAdd: engines.length > 0, add };
}
