import {
  type IndexerView,
  type SaveIndexerBody,
  useAddIndexer,
  useRemoveIndexer,
  useUpdateIndexer,
} from './api.gen';

type End = (saved: boolean) => void;

/** What an indexer's form does: save it, adding it when `indexer` is null, remove it, or
 *  cancel. `end` hears `true` once the server answers a save or a removal, `false` on cancel. */
export function useIndexerActions(indexer: IndexerView | null, end: End) {
  const add = useAddIndexer();
  const update = useUpdateIndexer();
  const remove = useRemoveIndexer();
  const mutations = [add, update, remove];
  const settle = settling(end);
  const write = (body: SaveIndexerBody) =>
    indexer ? update.run({ id: indexer.id, ...body }) : add.run(body);
  return {
    save: async (body: SaveIndexerBody) => settle(await write(body)),
    remove: async (id: string) => settle(await remove.run({ id })),
    cancel: () => end(false),
    busy: mutations.some((m) => m.busy),
    error: mutations.find((m) => m.error !== null)?.error ?? null,
  };
}

/** What {@link useIndexerActions} answers. */
export type IndexerActions = ReturnType<typeof useIndexerActions>;

function settling(end: End) {
  return (answered: unknown) => {
    if (answered) {
      end(true);
    }
  };
}
