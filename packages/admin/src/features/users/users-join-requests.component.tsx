import type { JoinRequest } from '@kromatv/client/sso';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Button, Disclosure, IconWell, ListRow, Section } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ApproveJoinModal } from '#admin/features/users/users-approve-modal.component';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { ReadFailed } from '#admin/shared/page/read-failed.component';

const POLL_MS = 15000;
const NOBODY: { waiting: JoinRequest[]; declined: JoinRequest[] } = { waiting: [], declined: [] };

function who(request: JoinRequest): string {
  return request.name ? `${request.name} · ${request.email}` : request.email;
}

interface RowProps {
  request: JoinRequest;
  onApproved: () => void;
  onChange: () => void;
}

function useJoinAnswer({ request, onApproved, onChange }: Readonly<RowProps>) {
  const { client } = useAdminHost();
  const [declining, setDeclining] = useState(false);
  const approve = () =>
    void ApproveJoinModal.call({ request }).then((made) => {
      if (made) {
        onApproved();
      }
    });
  const decline = () => {
    setDeclining(true);
    void client.sso.decline(request.id).finally(() => {
      setDeclining(false);
      onChange();
    });
  };
  return { declining, approve, decline };
}

function WaitingRow(props: Readonly<RowProps>) {
  const t = useT();
  const fmt = useFormat();
  const { request } = props;
  const answer = useJoinAnswer(props);
  return (
    <ListRow.Root size="md">
      <ListRow.Label>{who(request)}</ListRow.Label>
      <ListRow.Hint>
        {t('admin.joinRequestedVia', {
          provider: request.provider,
          when: fmt.elapsed(new Date(request.createdAt * 1000).toISOString()),
        })}
      </ListRow.Hint>
      <ListRow.Leading>
        <IconWell name="user-plus" size="sm" tone="accent" />
      </ListRow.Leading>
      <ListRow.Trailing>
        <Button size="sm" icon="check" label={t('admin.joinApprove')} onPress={answer.approve} />
        <Button
          variant="danger"
          size="sm"
          label={t('admin.joinDecline')}
          onPress={answer.decline}
          loading={answer.declining}
        />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

function DeclinedRow({
  request,
  onChange,
}: Readonly<{ request: JoinRequest; onChange: () => void }>) {
  const t = useT();
  const { client } = useAdminHost();
  return (
    <ListRow.Root size="md">
      <ListRow.Label>{who(request)}</ListRow.Label>
      <ListRow.Hint>{request.provider}</ListRow.Hint>
      <ListRow.Leading>
        <IconWell name="user-off" size="sm" tone="neutral" />
      </ListRow.Leading>
      <ListRow.Trailing>
        <Button
          variant="glass"
          size="sm"
          label={t('admin.joinAllowAgain')}
          onPress={() => void client.sso.forget(request.id).then(onChange, onChange)}
        />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

function DeclinedList({
  declined,
  onChange,
}: Readonly<{ declined: JoinRequest[]; onChange: () => void }>) {
  const t = useT();
  if (declined.length === 0) {
    return null;
  }
  return (
    <Disclosure.Root>
      <Disclosure.Trigger>{t('admin.joinDeclined', { count: declined.length })}</Disclosure.Trigger>
      <Disclosure.Panel>
        <Box gap={12}>
          {declined.map((request) => (
            <DeclinedRow key={request.id} request={request} onChange={onChange} />
          ))}
        </Box>
      </Disclosure.Panel>
    </Disclosure.Root>
  );
}

interface WaitingListProps {
  waiting: JoinRequest[];
  onChange: () => void;
  onApproved: () => void;
}

function WaitingList({ waiting, onChange, onApproved }: Readonly<WaitingListProps>) {
  const approved = () => {
    onChange();
    onApproved();
  };
  return waiting.map((request) => (
    <WaitingRow key={request.id} request={request} onChange={onChange} onApproved={approved} />
  ));
}

/** The people a sign-in provider vouched for who are waiting to be let in,
 * and the ones that were declined. Drawn only while there is someone in
 * either list, or when the lists could not be read. */
export function JoinRequests({ onApproved }: Readonly<{ onApproved: () => void }>) {
  const t = useT();
  const { client } = useAdminHost();
  const poll = usePoll(['admin', 'join-requests'], () => client.sso.joinRequests(), POLL_MS);
  const { waiting, declined } = poll.data ?? NOBODY;
  const refresh = () => void poll.reload();
  if (!poll.failed && waiting.length === 0 && declined.length === 0) {
    return null;
  }
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.joinRequests')}</Section.Title>
      </Section.Header>
      <Box gap={12}>
        {poll.failed ? <ReadFailed error={poll.error} /> : null}
        <WaitingList waiting={waiting} onChange={refresh} onApproved={onApproved} />
        <DeclinedList declined={declined} onChange={refresh} />
      </Box>
    </Section.Root>
  );
}
