import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { HEADER_RULE } from '#web/features/catalog/rematch/modal-shell';
import {
  RematchSearch,
  type RematchSearchProps,
} from '#web/features/catalog/rematch/rematch-search.component';

/** The top of the rematch dialog: the title being corrected and what was read
 * off its file, across from the search. */
export function RematchHeading({
  title,
  ...actions
}: Readonly<RematchSearchProps & { title: string }>) {
  const t = useT();
  const { found } = actions.search;
  return (
    <Box row align="flex-start" between gap={16} px={28} py={20} style={HEADER_RULE}>
      <Box shrink={1} minW={0}>
        <Text variant="overline" color="white/40">
          {t('rematch.title')}
        </Text>
        <h2>
          <Text variant="h2" mt={4} lines={1}>
            {title}
          </Text>
        </h2>
        {found?.year == null ? null : (
          <Text variant="meta" color="white/45" mt={2}>
            {t('rematch.parsedAs', { title: `${found.query} (${found.year})` })}
          </Text>
        )}
      </Box>
      <RematchSearch {...actions} />
    </Box>
  );
}
