import type { Middleware } from '@kromatv/client/network';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  EmptyState,
  IconButton,
  Row,
  Switch,
  Table,
  type TableColumn,
  Text,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useCallerName } from '#admin/network-callers.hook';
import { PollStatus } from '#admin/network-poll-status.component';

const MIDDLEWARE_POLL_MS = 15000;

interface MiddlewareColumn extends TableColumn {
  labelKey: MessageKey | null;
}

const COLUMNS: readonly MiddlewareColumn[] = [
  { labelKey: 'network.colOrder', width: 48 },
  { labelKey: 'network.colOwner', flex: 1.4, min: 160 },
  { labelKey: 'network.middlewareRequired', width: 112 },
  { labelKey: null, width: 96, align: 'end' },
];

/** The list with the middleware at `from` moved by `offset`, or `null` when
 * that would take it off either end. */
export function moved(list: readonly Middleware[], from: number, offset: -1 | 1) {
  const to = from + offset;
  const one = list[from];
  if (!one || to < 0 || to >= list.length) {
    return null;
  }
  const rest = list.filter((_, index) => index !== from);
  return [...rest.slice(0, to), one, ...rest.slice(to)];
}

function skippedText(one: Middleware, t: ReturnType<typeof useT>): string | null {
  if (one.skipped === 0) {
    return null;
  }
  return one.skipped === 1
    ? t('network.middlewareSkippedOnce')
    : t('network.middlewareSkipped', { count: one.skipped });
}

interface MovesProps {
  index: number;
  count: number;
  name: string;
  onMove: (offset: -1 | 1) => void;
}

function MiddlewareMoves({ index, count, name, onMove }: Readonly<MovesProps>) {
  const t = useT();
  return (
    <Row gap={2}>
      <IconButton
        variant="ghost"
        control="sm"
        icon="arrow-up"
        label={t('network.middlewareUp', { module: name })}
        disabled={index === 0}
        onPress={() => onMove(-1)}
      />
      <IconButton
        variant="ghost"
        control="sm"
        icon="arrow-down"
        label={t('network.middlewareDown', { module: name })}
        disabled={index === count - 1}
        onPress={() => onMove(1)}
      />
    </Row>
  );
}

function MiddlewareName({ one, name }: Readonly<{ one: Middleware; name: string }>) {
  const t = useT();
  const skipped = skippedText(one, t);
  return (
    <Box minW={0}>
      <Row gap={8}>
        <Text variant="label" lines={1}>
          {name}
        </Text>
        {one.answering ? null : <Badge tone="warning">{t('network.middlewareSilent')}</Badge>}
      </Row>
      {skipped ? (
        <Text variant="meta" color="textDim" mt={2}>
          {skipped}
        </Text>
      ) : null}
    </Box>
  );
}

interface MiddlewareRowProps {
  one: Middleware;
  list: readonly Middleware[];
  index: number;
  name: string;
  onSave: (next: readonly Middleware[]) => void;
}

function MiddlewareRow({ one, list, index, name, onSave }: Readonly<MiddlewareRowProps>) {
  const t = useT();
  const move = (offset: -1 | 1) => {
    const next = moved(list, index, offset);
    if (next) {
      onSave(next);
    }
  };
  return (
    <Table.Row>
      <Table.Cell>
        <Text variant="meta" color="textMuted">
          {index + 1}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <MiddlewareName one={one} name={name} />
      </Table.Cell>
      <Table.Cell>
        <Switch
          checked={one.required}
          onCheckedChange={(required) =>
            onSave(list.map((kept) => (kept === one ? { ...one, required } : kept)))
          }
          label={t('network.middlewareRequiredHint', { module: name })}
        />
      </Table.Cell>
      <Table.Cell>
        <MiddlewareMoves index={index} count={list.length} name={name} onMove={move} />
      </Table.Cell>
    </Table.Row>
  );
}

function useMiddlewareSave(reload: () => Promise<void>) {
  const { client } = useAdminHost();
  const [saveFailed, setSaveFailed] = useState(false);
  const save = async (next: readonly Middleware[]) => {
    try {
      await client.network.saveMiddleware({
        middleware: next.map(({ module, required }) => ({ module, required })),
      });
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
    await reload();
  };
  return { save, saveFailed };
}

interface MiddlewareListProps {
  list: readonly Middleware[];
  reload: () => Promise<void>;
}

function MiddlewareList({ list, reload }: Readonly<MiddlewareListProps>) {
  const t = useT();
  const callerName = useCallerName();
  const { save, saveFailed } = useMiddlewareSave(reload);
  if (list.length === 0) {
    return (
      <EmptyState.Root icon="filter">
        <EmptyState.Title>{t('network.middlewareEmpty')}</EmptyState.Title>
        <EmptyState.Hint>{t('network.middlewareEmptyHint')}</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  return (
    <>
      <Text variant="meta" color="textMuted" mb={16}>
        {t('network.middlewareIntro')}
      </Text>
      {saveFailed ? (
        <Text variant="meta" color="danger" mb={12}>
          {t('network.middlewareSaveFailed')}
        </Text>
      ) : null}
      <Table.Root label={t('network.tabMiddleware')} columns={COLUMNS}>
        <Table.Header>
          <Table.Row>
            {COLUMNS.map((column, index) => (
              <Table.Cell key={column.labelKey ?? index}>
                {column.labelKey ? t(column.labelKey) : ''}
              </Table.Cell>
            ))}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {list.map((one, index) => (
            <MiddlewareRow
              key={one.module}
              one={one}
              list={list}
              index={index}
              name={callerName(one.module)}
              onSave={(next) => void save(next)}
            />
          ))}
        </Table.Body>
      </Table.Root>
    </>
  );
}

export function NetworkMiddleware() {
  const { client } = useAdminHost();
  const poll = usePoll(
    ['admin', 'network', 'middleware'],
    () => client.network.middleware(),
    MIDDLEWARE_POLL_MS,
  );
  return (
    <>
      <PollStatus poll={poll} rows={3} />
      {poll.data ? <MiddlewareList list={poll.data.middleware} reload={poll.reload} /> : null}
    </>
  );
}
