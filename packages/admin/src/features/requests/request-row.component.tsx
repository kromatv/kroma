import type { MediaRequest } from '@kromatv/client/requests';
import { TABULAR, Table } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Avatar, Box, Row, Text } from '@kromatv/ui/kit';
import { KindPill } from '#admin/shared/pills/kind-pill.component';
import { PosterArt } from '#admin/shared/titles/poster-art.component';
import { requestFacts } from '#admin/features/requests/request-status';
import { RequestStatusChip } from '#admin/features/requests/request-status-chip.component';
import { TextCell } from '#admin/shared/console/headed-table.component';

interface RowProps {
  req: MediaRequest;
  canReview: boolean;
  onOpen: () => void;
  onApprove: () => void;
  onDeny: () => void;
}

function TitleCell({ req }: Readonly<{ req: MediaRequest }>) {
  const t = useT();
  return (
    <Table.Cell row gap={14}>
      <PosterArt url={req.posterUrl} title={req.title} w={32} h={46} radius="xs" />
      <Box flex minW={0}>
        <Row gap={10} align="center" minW={0}>
          <Text variant="label" lines={1} shrink={1} minW={0}>
            {req.title}
          </Text>
          <Box shrink={0}>
            <KindPill kind={req.kind} />
          </Box>
        </Row>
        <Text variant="meta" color="textDim" lines={1} mt={3}>
          {requestFacts(t, req)}
        </Text>
      </Box>
    </Table.Cell>
  );
}

function RequesterCell({ req }: Readonly<{ req: MediaRequest }>) {
  const t = useT();
  return (
    <Table.Cell row gap={10}>
      <Avatar name={req.requestedByName ?? '?'} size={26} circle />
      <Text variant="meta" color="textMuted" lines={1}>
        {req.requestedByName ?? t('requests.unknownUser')}
      </Text>
    </Table.Cell>
  );
}

function ReviewCell({ req, canReview, onApprove, onDeny }: Readonly<Omit<RowProps, 'onOpen'>>) {
  const t = useT();
  return (
    <Table.Cell row gap={6} justify="flex-end">
      {canReview && req.status === 'pending' ? (
        <>
          <Table.Action
            tone="success"
            icon="check"
            label={t('requests.approve')}
            onPress={onApprove}
          />
          <Table.Action tone="danger" icon="x" label={t('requests.deny')} onPress={onDeny} />
        </>
      ) : null}
    </Table.Cell>
  );
}

export function RequestRowView({ onOpen, ...row }: Readonly<RowProps>) {
  const { req } = row;
  return (
    <Table.Row onPress={onOpen}>
      <TitleCell req={req} />
      <RequesterCell req={req} />
      <TextCell color="textDim" style={TABULAR}>
        {new Date(req.createdAt).toLocaleDateString()}
      </TextCell>
      <Table.Cell align="flex-start">
        <RequestStatusChip status={req.status} progress={req.progress} />
      </Table.Cell>
      <ReviewCell {...row} />
    </Table.Row>
  );
}
