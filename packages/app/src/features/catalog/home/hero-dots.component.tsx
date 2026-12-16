import { entryId, entryTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Focusable, styles, useStyles } from '@kromatv/ui/kit';
import type { RowEntry } from './row-entry';

const DOT = 6;

const sDefinition = styles({
  dots: { row: true, center: true, gap: DOT },
  dot: { w: DOT, h: DOT, bg: 'text/30', radius: 'indicator' },
  current: { w: DOT * 3, bg: 'text' },
});

interface HeroDotsProps {
  entries: readonly RowEntry[];
  page: number;
  onSelect: (page: number) => void;
}

/** One dot a title under the hero, the page in view drawn long; a dot turns to its title. */
export function HeroDots({ entries, page, onSelect }: Readonly<HeroDotsProps>) {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Box style={s.dots} accessibilityRole="tablist">
      {entries.map(({ entry }, index) => (
        <Focusable
          key={entryId(entry)}
          role="tab"
          selected={index === page}
          label={t('content.heroShow', { title: entryTitle(entry) })}
          hitSlop={8}
          onPress={() => onSelect(index)}
          style={[s.dot, index === page ? s.current : null]}
        />
      ))}
    </Box>
  );
}
