import { StepFailure } from '@kromatv/admin';
import { useT } from '@kromatv/ui';
import { Button, Callout, GuidedFlow, ListRow } from '@kromatv/ui/kit';
import { InvitationRow } from '#web/features/setup/people/invitation-row.component';
import { PeopleDialogs } from '#web/features/setup/people/people-dialogs.component';
import { type People, usePeople } from '#web/features/setup/people/use-people.hook';
import { StepFooter } from '#web/features/setup/step-footer.component';
import { StepHeader } from '#web/features/setup/step-header.component';
import { Unread } from '#web/shared/ui/page/unread.component';

function InvitationList({ people }: Readonly<{ people: People }>) {
  if (people.open.length === 0) {
    return null;
  }
  return (
    <ListRow.Group>
      {people.open.map((invite) => (
        <InvitationRow
          key={invite.token}
          invite={invite}
          link={people.linkOf(invite)}
          onMail={() => people.setMailing(invite)}
          onEdit={() => people.setEditing(invite)}
          onRevoke={() => void people.revoke(invite.token)}
        />
      ))}
    </ListRow.Group>
  );
}

function InviteMore({ busy, onInvite }: Readonly<{ busy: boolean; onInvite: () => void }>) {
  const t = useT();
  return (
    <>
      <Button
        variant="outline"
        size="md"
        icon="user-plus"
        label={t('setup.peopleInvite')}
        loading={busy}
        onPress={onInvite}
      />
      <Callout.Root tone="neutral" icon="eye" size="sm">
        <Callout.Title>{t('setup.peopleRightsTitle')}</Callout.Title>
        <Callout.Detail>{t('setup.peopleRightsDetail')}</Callout.Detail>
      </Callout.Root>
    </>
  );
}

/** Who else watches here. Each invitation is a link, and the person who opens
 * it sets their own password. A link says what its account may do. The owner
 * changes those rights, has the server send the link by mail, or deletes it. */
export function PeopleStep({
  onBack,
  onContinue,
}: Readonly<{ onBack: () => void; onContinue: () => void }>) {
  const t = useT();
  const people = usePeople();
  return (
    <>
      <StepHeader title={t('setup.peopleTitle')} subtitle={t('setup.peopleSub')} />
      <GuidedFlow.Panel>
        <StepFailure error={people.error} />
        <Unread error={people.unread} />
        <InvitationList people={people} />
        <InviteMore busy={people.busy} onInvite={() => void people.create()} />
      </GuidedFlow.Panel>
      <StepFooter onBack={onBack}>
        <GuidedFlow.Next onPress={onContinue} />
      </StepFooter>
      <PeopleDialogs people={people} />
    </>
  );
}
