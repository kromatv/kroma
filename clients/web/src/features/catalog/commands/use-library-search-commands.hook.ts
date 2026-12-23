import { useDebouncedValue } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { matchText } from '@kromatv/ui/kit';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  type TitleCommandContext,
  titleCommand,
} from '#web/features/catalog/commands/title-command';
import { useTitleActions } from '#web/features/catalog/commands/use-title-actions.hook';
import { useCommandQuery, useCommands } from '#web/shared/lib/commands/command-menu';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWatched } from '#web/shared/lib/providers/watched';

const DEBOUNCE_MS = 180;
const MIN_LENGTH = 2;
const LIMIT = 6;

/** The library's titles that answer what is typed in the command menu, then the way
 *  out to the search page, which also reaches what is not in the library yet. The server
 *  searches casts and synopses and forgives typos, and answers loosely. So when some
 *  titles are named what was typed, the loose ones are noise and have to match to stay,
 *  and when none are, it knows something the menu cannot see and all of them stay. */
export function useLibrarySearchCommands(): void {
  const t = useT();
  const { client } = useAuth();
  const { isWatched } = useWatched();
  const actions = useTitleActions();
  const typed = useCommandQuery().trim();
  const settled = useDebouncedValue(typed, DEBOUNCE_MS);
  const { data = [] } = useQuery({
    queryKey: ['commandMenu', 'titles', settled],
    enabled: settled.length >= MIN_LENGTH,
    placeholderData: keepPreviousData,
    queryFn: async () => (await client.media.search(settled, { limit: LIMIT })).results,
  });
  const context: TitleCommandContext = { t, artwork: client.media.artwork, isWatched, actions };

  const rows = typed.length >= MIN_LENGTH ? data.map((hit) => titleCommand(hit, context)) : [];
  const named = rows.some((row) => matchText(row.label, typed) !== null);

  useCommands(
    rows.map((row) => ({ ...row, always: !named })),
    { group: t('commands.groupTitles'), primaryLabel: t('commands.actionOpenTitle') },
  );

  useCommands([
    typed && {
      label: t('commands.searchEverywhere'),
      group: t('nav.search'),
      icon: 'search',
      meta: typed,
      always: true,
      primaryLabel: t('commands.actionSeeResults'),
      to: '/search',
      search: { q: typed, type: 'all' },
    },
  ]);
}
