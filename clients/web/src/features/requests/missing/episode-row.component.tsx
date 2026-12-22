import type { CalendarEntry } from '@kromatv/client/requests';
import { episodeTag } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  CheckboxFace,
  Focusable,
  Icon,
  IconButton,
  Row,
  Spinner,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import { EpisodeCells } from '#web/features/requests/missing/episode-cells.component';
import { epKey, type MissingGroup } from '#web/features/requests/missing/missing-model';
import type { GroupAction } from '#web/features/requests/missing/missing-verbs';
import type { MissingActions } from '#web/features/requests/missing/use-missing-actions.hook';

const CHECKBOX = 'checkbox';

const ROW_ACTION = {
  search: { icon: 'search', key: 'requests.searchUnit', started: 'requests.searchStarted' },
  follow: { icon: 'plus', key: 'requests.followUnit', started: 'monitoring.action' },
  request: { icon: 'plus', key: 'requests.askUnit', started: 'requests.asked' },
} as const;

const sDefinition = styles({
  episode: { row: true, align: 'center', gap: 16, flex: true, minW: 0, py: 10, ps: 14 },
});

interface RowActionProps {
  action: Exclude<GroupAction, 'none'>;
  name: string;
  busy: boolean;
  started: boolean;
  onRun: () => void;
}

function RowAction({ action, name, busy, started, onRun }: Readonly<RowActionProps>) {
  const t = useT();
  const { icon, key, started: startedKey } = ROW_ACTION[action];
  if (started) {
    return (
      <IconButton variant="ghost" control="sm" label={t(startedKey)} disabled>
        <Icon name="check" size={16} color="success" />
      </IconButton>
    );
  }
  return (
    <IconButton
      variant="ghost"
      control="sm"
      icon={icon}
      label={t(key, { item: name })}
      onPress={onRun}
      disabled={busy}
    >
      {busy ? <Spinner size={15} /> : null}
    </IconButton>
  );
}

interface EpisodePickProps {
  entry: CalendarEntry;
  name: string;
  actions: MissingActions;
}

function EpisodePick({ entry, name, actions }: Readonly<EpisodePickProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const key = epKey(entry);
  const picked = actions.selected.has(key);
  return (
    <Focusable
      role={CHECKBOX}
      checked={picked}
      onPress={() => actions.toggleRow(key)}
      label={t('requests.selectUnit', { item: name })}
      style={s.episode}
    >
      <CheckboxFace checked={picked} />
      <EpisodeCells entry={entry} />
    </Focusable>
  );
}

interface EpisodeRowProps {
  entry: CalendarEntry;
  group: MissingGroup;
  actions: MissingActions;
}

/** One missing episode: a checkbox to pick it, and what the reader can do about it
 * alone. Only its facts when there is nothing they can do. */
export function EpisodeRow({ entry, group, actions }: Readonly<EpisodeRowProps>) {
  const action = actions.actionOf(group);
  if (action === 'none') {
    return (
      <Row gap={16} py={10} px={14}>
        <EpisodeCells entry={entry} />
      </Row>
    );
  }
  const name = [group.title, episodeTag(entry), entry.episodeTitle].filter(Boolean).join(' · ');
  return (
    <Row minW={0}>
      <EpisodePick entry={entry} name={name} actions={actions} />
      <Box px={8} justify="center">
        <RowAction
          action={action}
          name={name}
          busy={actions.busyKeys.has(epKey(entry))}
          started={actions.startedKeys.has(epKey(entry))}
          onRun={() => actions.run(group, [entry])}
        />
      </Box>
    </Row>
  );
}
