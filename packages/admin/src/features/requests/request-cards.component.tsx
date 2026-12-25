import type { MediaRequest } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import {
  Avatar,
  Box,
  Button,
  Callout,
  Divider,
  Field,
  IconButton,
  Row,
  Skeleton,
  Surface,
  Text,
  styles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { KindPill } from '#admin/shared/pills/kind-pill.component';
import { PosterArt } from '#admin/shared/titles/poster-art.component';
import { RequestStatusChip } from '#admin/features/requests/request-status-chip.component';

interface IdentityProps {
  req: MediaRequest;
  overview?: string | null;
  posterUrl?: string | null;
  localId?: string | null;
}

function OpenInLibrary({ req, localId }: Readonly<{ req: MediaRequest; localId: string }>) {
  const t = useT();
  return (
    <AdminLink to={req.kind === 'show' ? '/shows/$id' : '/movies/$id'} params={{ id: localId }}>
      <Button variant="ghost" size="sm" icon="external-link" label={t('requests.openInLibrary')} />
    </AdminLink>
  );
}

function IdentityFace({ req, posterUrl, localId }: Readonly<IdentityProps>) {
  return (
    <Box row gap={16}>
      <PosterArt url={posterUrl ?? req.posterUrl} title={req.title} w={70} h={104} radius="xs" />
      <Box shrink={1} minW={0} pt={4} align="flex-start" gap={10}>
        <KindPill kind={req.kind} />
        <RequestStatusChip status={req.status} />
        {localId ? <OpenInLibrary req={req} localId={localId} /> : null}
      </Box>
    </Box>
  );
}

/** What was asked for: its artwork, kind, state and synopsis, the way to the
 *  title when the library holds it, and the note a denial left. */
export function IdentityCard(props: Readonly<IdentityProps>) {
  const { req, overview } = props;
  return (
    <Surface elevated radius="xl" pad="lg">
      <IdentityFace {...props} />
      {overview ? (
        <Text variant="meta" color="textDim" mt={14} lines={5}>
          {overview}
        </Text>
      ) : null}
      {req.note ? (
        <Box mt={14}>
          <Callout.Root tone="danger">
            <Callout.Title>{req.note}</Callout.Title>
          </Callout.Root>
        </Box>
      ) : null}
    </Surface>
  );
}

/** Who asked, and when. */
export function RequesterCard({ req }: Readonly<{ req: MediaRequest }>) {
  const t = useT();
  const at = new Date(req.createdAt);
  return (
    <Surface elevated radius="xl" pad="lg">
      <Text variant="overline" color="textDim" mb={12}>
        {t('requests.requestedBy')}
      </Text>
      <Row gap={12}>
        <Avatar name={req.requestedByName ?? '?'} size={34} circle />
        <Box shrink={1} minW={0}>
          <Text variant="label" lines={1}>
            {req.requestedByName ?? t('requests.unknownUser')}
          </Text>
          <Text variant="meta" color="textDim">
            {`${at.toLocaleDateString()} ${at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
          </Text>
        </Box>
      </Row>
    </Surface>
  );
}

interface ModerationProps {
  req: MediaRequest;
  busy: boolean;
  onApprove: () => void;
  onStartDeny: () => void;
  onDelete: () => void;
}

function ApproveButton({
  req,
  busy,
  onApprove,
}: Readonly<Pick<ModerationProps, 'req' | 'busy' | 'onApprove'>>) {
  const t = useT();
  const failed = req.status === 'failed';
  if (!failed && req.status !== 'pending') {
    return null;
  }
  return (
    <Button
      size="sm"
      icon="check"
      label={t(failed ? 'requests.retry' : 'requests.approve')}
      onPress={onApprove}
      loading={busy}
    />
  );
}

/** Approving, retrying, denying and deleting a request, as its state allows. */
export function Moderation(props: Readonly<ModerationProps>) {
  const { req, busy, onStartDeny, onDelete } = props;
  const t = useT();
  const pending = req.status === 'pending';
  return (
    <>
      <ApproveButton {...props} />
      {pending ? (
        <Button
          variant="danger"
          size="sm"
          icon="x"
          label={t('requests.deny')}
          onPress={onStartDeny}
        />
      ) : null}
      <IconButton
        control="sm"
        icon="trash"
        label={t('requests.delete')}
        onPress={onDelete}
        disabled={busy}
      />
    </>
  );
}

interface DenyProps {
  busy: boolean;
  note: string;
  onNote: (note: string) => void;
  onDeny: (note: string) => void;
  onCancel: () => void;
}

/** The note a denial carries back to the person who asked, and its confirm. */
export function DenyForm({ busy, note, onNote, onDeny, onCancel }: Readonly<DenyProps>) {
  const t = useT();
  return (
    <Surface elevated radius="xl" pad="lg">
      <Box gap={10}>
        <Field.Root label={t('requests.denyNote')} value={note} onValueChange={onNote}>
          <Field.Input icon="note" placeholder={t('requests.denyNote')} />
        </Field.Root>
        <Row gap={10}>
          <Button
            variant="danger"
            icon="x"
            label={t('requests.confirmDeny')}
            onPress={() => onDeny(note.trim())}
            loading={busy}
          />
          <Button variant="ghost" label={t('common.cancel')} onPress={onCancel} />
        </Row>
      </Box>
    </Surface>
  );
}

const s = styles({
  columns: { gap: 16, align: 'flex-start', '@lg': { row: true } },
  side: { w: '100%', shrink: 0, gap: 16, '@lg': { w: 320 } },
  main: { flex: true, minW: 0, w: '100%', '@lg': { w: 'auto' } },
});

/** The request page's two columns: the title and its requester beside the
 *  search, stacked below `lg`. */
export function RequestColumns({ side, main }: Readonly<{ side: ReactNode; main: ReactNode }>) {
  return (
    <Box style={s.columns}>
      <Box style={s.side}>{side}</Box>
      <Box style={s.main}>{main}</Box>
    </Box>
  );
}

/** The request page while its request loads. */
export function DetailSkeleton() {
  return (
    <Box gap={16} aria-busy>
      <Skeleton w={280} h={28} radius="sm" />
      <Divider color="tint/6" />
      <RequestColumns
        side={<Skeleton w="100%" h={168} radius="xl" />}
        main={<Skeleton w="100%" h={320} radius="xl" />}
      />
    </Box>
  );
}
