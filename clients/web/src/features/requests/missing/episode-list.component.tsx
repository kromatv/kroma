import type { CalendarEntry } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  classes,
  Divider,
  MEMBER_INSET,
  RingScope,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { EpisodeRow } from '#web/features/requests/missing/episode-row.component';
import { epKey, type MissingGroup } from '#web/features/requests/missing/missing-model';
import type { MissingActions } from '#web/features/requests/missing/use-missing-actions.hook';

const COLLAPSE_OVER = 12;
const COLLAPSED_ROWS = 10;

const sDefinition = styles({
  list: { m: 0, p: MEMBER_INSET, listStyleType: 'none' },
  listItem: { display: 'block' },
});

interface FoldRowProps {
  hidden: number;
  onToggle: () => void;
}

function FoldRow({ hidden, onToggle }: Readonly<FoldRowProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <li className={classes(s.listItem)}>
      <Divider color="tint/4" />
      <Box px={6} py={6} self="flex-start">
        <Button
          variant="ghost"
          size="sm"
          iconRight={hidden > 0 ? 'chevron-down' : 'chevron-up'}
          label={hidden > 0 ? t('requests.showMore', { count: hidden }) : t('requests.showLess')}
          onPress={onToggle}
        />
      </Box>
    </li>
  );
}

interface EpisodeListProps {
  episodes: readonly CalendarEntry[];
  group: MissingGroup;
  actions: MissingActions;
}

/** The episodes a title lacks. Past twelve it shows ten, and a way to the rest. */
export function EpisodeList({ episodes, group, actions }: Readonly<EpisodeListProps>) {
  const s = useStyles(sDefinition);
  const [expanded, setExpanded] = useState(false);
  if (episodes.length === 0) {
    return null;
  }
  const foldable = episodes.length > COLLAPSE_OVER;
  const visible = foldable && !expanded ? episodes.slice(0, COLLAPSED_ROWS) : episodes;
  return (
    <RingScope placement="inside" corner="xl">
      <ul className={classes(s.list)}>
        {visible.map((entry, index) => (
          <li key={epKey(entry)} className={classes(s.listItem)}>
            {index > 0 ? <Divider color="tint/4" /> : null}
            <EpisodeRow entry={entry} group={group} actions={actions} />
          </li>
        ))}
        {foldable ? (
          <FoldRow
            hidden={episodes.length - visible.length}
            onToggle={() => setExpanded((open) => !open)}
          />
        ) : null}
      </ul>
    </RingScope>
  );
}
