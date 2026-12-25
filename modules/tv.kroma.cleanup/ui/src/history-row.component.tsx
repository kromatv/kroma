import { useFormat, useT } from '@kromatv/module-sdk';
import { Badge, type BadgeTone, Button, ListRow, Row, Text } from '@kromatv/ui/kit';
import { type Removal, usePutBack, useRules } from './api.gen';
import { Poster } from './poster.component';
import { outcomeOf, type Stage, stageOf } from './removal-text';
import { type RowGroup, total } from './rows';
import { whichOf } from './title-text';
import { useRefresh } from './use-refresh.hook';

const TONE = {
  underWay: 'info',
  waiting: 'neutral',
  outOfReach: 'neutral',
  deleted: 'neutral',
  stayed: 'neutral',
  failed: 'danger',
  back: 'success',
} as const satisfies Record<Stage, BadgeTone>;

type HistoryGroup = Readonly<{ group: RowGroup<Removal> }>;

/** What became of a film, or of the episodes of a show removed together. */
export function HistoryRow({ group }: HistoryGroup) {
  const t = useT();
  const { title } = group.head;
  const stage = stageOf(group.head);
  return (
    <ListRow.Root>
      <ListRow.Leading>
        <Poster title={title} />
      </ListRow.Leading>
      <ListRow.Label>{title.title}</ListRow.Label>
      <Facts group={group} />
      <Row gap={8} align="center" wrap mt={4}>
        <Badge tone={TONE[stage]}>{t(`cleanup.stage.${stage}`)}</Badge>
        <Outcome removal={group.head} />
      </Row>
      <ListRow.Trailing>{stage === 'waiting' ? <PutBack group={group} /> : null}</ListRow.Trailing>
    </ListRow.Root>
  );
}

function Facts({ group }: HistoryGroup) {
  const t = useT();
  const fmt = useFormat();
  const libraries = useRules();
  const { title, days, confirmedBy, askedAt } = group.head;
  const size = total(group.rows, (one) => one.size);
  const which = whichOf(t, group.rows);
  const library = libraries.find(({ id }) => id === title.library)?.name ?? title.library;
  const facts = [which, size > 0 ? fmt.bytes(size) : ''].filter(Boolean).join(' · ');
  return (
    <>
      {facts ? <ListRow.Hint>{facts}</ListRow.Hint> : null}
      <ListRow.Hint>
        {[
          t('cleanup.rule', { library, count: days }),
          t('cleanup.confirmedBy', { name: confirmedBy, when: fmt.elapsed(askedAt) }),
        ].join(' · ')}
      </ListRow.Hint>
    </>
  );
}

function Outcome({ removal }: Readonly<{ removal: Removal }>) {
  const t = useT();
  const outcome = outcomeOf(t, removal);
  return outcome ? (
    <Text variant="meta" color="textDim" shrink={1}>
      {outcome}
    </Text>
  ) : null;
}

function PutBack({ group }: HistoryGroup) {
  const t = useT();
  const putBack = usePutBack();
  const refresh = useRefresh();
  const all = async () => {
    await Promise.all(group.rows.map(({ id }) => putBack.run({ id })));
    await refresh();
  };
  return (
    <Button
      size="sm"
      variant="glass"
      icon="arrow-back-up"
      label={t('cleanup.putBack')}
      loading={putBack.busy}
      onPress={() => void all()}
    />
  );
}
