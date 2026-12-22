import { useT } from '@kromatv/ui';
import { Button, Checkbox, Row } from '@kromatv/ui/kit';
import { groupMarks } from '#web/features/requests/missing/group-marks';
import { isFollowed, type MissingGroup } from '#web/features/requests/missing/missing-model';
import type { MissingActions } from '#web/features/requests/missing/use-missing-actions.hook';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const GROUP_ACTION = {
  search: { icon: 'search', key: 'requests.searchNow', started: 'requests.searchStarted' },
  follow: { icon: 'radar', key: 'requests.followEpisodes', started: 'monitoring.action' },
  request: { icon: 'plus', key: 'requests.askEpisodes', started: 'requests.asked' },
} as const;

interface GroupProps {
  group: MissingGroup;
  actions: MissingActions;
}

/** Picks every row of the title. Not drawn when there is nothing to do with them. */
export function GroupCheckbox({ group, actions }: Readonly<GroupProps>) {
  const t = useT();
  if (actions.actionOf(group) === 'none') {
    return null;
  }
  const { allPicked, somePicked } = groupMarks(group, actions);
  return (
    <Checkbox
      checked={allPicked}
      indeterminate={somePicked}
      onCheckedChange={(pick) => actions.toggleGroup(group, pick)}
      label={t('requests.selectUnit', { item: group.title })}
    />
  );
}

function GroupActionButton({ group, actions }: Readonly<GroupProps>) {
  const t = useT();
  const action = actions.actionOf(group);
  if (action === 'none') {
    return null;
  }
  const { icon, key, started: startedKey } = GROUP_ACTION[action];
  const { busy, started } = groupMarks(group, actions);
  if (started) {
    return <Button variant="glass" size="sm" icon="check" label={t(startedKey)} disabled />;
  }
  return (
    <Button
      variant="glass"
      size="sm"
      icon={icon}
      label={t(key)}
      onPress={() => actions.run(group, group.items)}
      loading={busy}
    />
  );
}

function MonitoringLink({ group, actions }: Readonly<GroupProps>) {
  const t = useT();
  if (!isFollowed(group) || !actions.canMonitor) {
    return null;
  }
  return (
    <Button variant="glass" size="sm" icon="radar" label={t('monitoring.manage')} asChild>
      <RouteLink
        to="/admin/monitoring/$kind/$tmdbId"
        params={{ kind: group.kind, tmdbId: String(group.tmdbId) }}
      />
    </Button>
  );
}

/** What the reader can do about the whole title. */
export function GroupButtons(props: Readonly<GroupProps>) {
  return (
    <Row gap={8} justify="flex-end">
      <GroupActionButton {...props} />
      <MonitoringLink {...props} />
    </Row>
  );
}
