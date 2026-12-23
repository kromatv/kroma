import { useT } from '@kromatv/module-sdk';
import { Box, Button, Callout, Dialog, Field, InputGroup, Row } from '@kromatv/ui/kit';
import { useState } from 'react';
import { PROBLEM } from './plus-problem';
import { type NameDraft, useNameDraft } from './use-name-draft.hook';

interface PlusNameProps {
  /** What its owner chose for the server to be reached by. */
  name: string | null;
  /** Where the server is reached now. */
  address: string;
}

/** Where an administrator chooses the first word of this server's address. */
export function PlusName({ name, address }: Readonly<PlusNameProps>) {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Row>
      <Button
        size="sm"
        variant="outline"
        label={t(name ? 'admin.plusNameChange' : 'admin.plusNameChoose')}
        onPress={() => setIsOpen(true)}
      />
      {isOpen ? (
        <NameDialog name={name} address={address} onClose={() => setIsOpen(false)} />
      ) : null}
    </Row>
  );
}

function NameDialog({ name, address, onClose }: Readonly<PlusNameProps & { onClose: () => void }>) {
  const t = useT();
  const draft = useNameDraft(name, onClose);
  const zone = address.slice(address.indexOf('.'));
  return (
    <Dialog.Root open onClose={onClose} title={t('admin.plusAddress')}>
      <Dialog.Panel>
        <Box gap={20}>
          <NameField draft={draft} zone={zone} />
          <Callout.Root icon="alert-triangle">
            <Callout.Title>{t('admin.plusNameMoves')}</Callout.Title>
            <Callout.Detail>{t('admin.plusNameMovesHint')}</Callout.Detail>
          </Callout.Root>
        </Box>
      </Dialog.Panel>
      <Dialog.Footer>
        <NameActions draft={draft} isChosen={name !== null} onClose={onClose} />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

interface NameActionsProps {
  draft: NameDraft;
  isChosen: boolean;
  onClose: () => void;
}

function NameActions({ draft, isChosen, onClose }: Readonly<NameActionsProps>) {
  const t = useT();
  const { busy, save, reset } = draft;
  return (
    <Dialog.Actions
      cancelLabel={t('common.cancel')}
      onCancel={onClose}
      confirmLabel={t('common.save')}
      onConfirm={() => save?.()}
      busy={busy}
      disabled={!save}
    >
      {isChosen ? (
        <Button
          size="sm"
          variant="ghost"
          label={t('admin.plusNameReset')}
          disabled={busy}
          onPress={reset}
        />
      ) : null}
    </Dialog.Actions>
  );
}

function NameField({ draft, zone }: Readonly<{ draft: NameDraft; zone: string }>) {
  const t = useT();
  const { typed, setTyped, problem, save } = draft;
  const label = t('admin.plusName');
  return (
    <Field.Root label={label} error={problem ? t(PROBLEM[problem]) : undefined}>
      <InputGroup.Root label={label} invalid={problem !== null}>
        <InputGroup.Input
          type="url"
          autoFocus
          value={typed}
          onValueChange={setTyped}
          onSubmit={save}
        />
        <InputGroup.Addon align="inline-end">
          <InputGroup.Text>{zone}</InputGroup.Text>
        </InputGroup.Addon>
      </InputGroup.Root>
      <Field.Hint>{t('admin.plusNameRule')}</Field.Hint>
    </Field.Root>
  );
}
