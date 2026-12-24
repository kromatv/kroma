import { useT } from '@kromatv/ui';
import { Box, Chip, FocusRegion, styles, Text, useStyles } from '@kromatv/ui/kit';

interface RecentSearchesProps {
  terms: readonly string[];
  onPick: (term: string) => void;
}

/** The last searches that led somewhere, on one line of the remote. */
export function RecentSearches({ terms, onPick }: Readonly<RecentSearchesProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (terms.length === 0) {
    return null;
  }
  return (
    <Box mt={28} gap={12} minH={0}>
      <Text variant="overlineTv" color="textDim">
        {t('search.recent')}
      </Text>
      <FocusRegion style={s.row}>
        {terms.map((term) => (
          <Chip
            key={term}
            size="tv"
            variant="subtle"
            focusScale={1.06}
            label={term}
            onPress={() => onPick(term)}
            style={s.term}
          />
        ))}
      </FocusRegion>
    </Box>
  );
}

const sDefinition = styles({
  row: { row: true, wrap: true, gap: 10 },
  term: { maxW: 400 },
});
