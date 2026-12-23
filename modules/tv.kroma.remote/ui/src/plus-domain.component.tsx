import { useT } from '@kromatv/module-sdk';
import {
  Box,
  Button,
  CopyButton,
  DataField,
  Dialog,
  Field,
  Row,
  Text,
  useConfirm,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAttach } from './api.gen';
import { PROBLEM } from './plus-problem';
import { Note } from './progress-line.component';
import { useAsked } from './use-asked.hook';
import { type DomainDraft, useDomainDraft } from './use-domain-draft.hook';

const EXAMPLE = 'films.example.com';

interface PlusAttachProps {
  /** Where the server is reached now. */
  address: string;
}

/** Where an administrator has this server answer at a domain of their own too. */
export function PlusAttach({ address }: Readonly<PlusAttachProps>) {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Row>
      <Button
        size="sm"
        variant="outline"
        label={t('admin.plusDomainAttach')}
        onPress={() => setIsOpen(true)}
      />
      {isOpen ? <DomainDialog address={address} onClose={() => setIsOpen(false)} /> : null}
    </Row>
  );
}

function DomainDialog({ address, onClose }: Readonly<PlusAttachProps & { onClose: () => void }>) {
  const t = useT();
  const draft = useDomainDraft(onClose);
  const { wanted, busy, save } = draft;
  return (
    <Dialog.Root open onClose={onClose} title={t('admin.plusDomain')}>
      <Dialog.Panel>
        <Box gap={20}>
          <DomainField draft={draft} />
          <DomainRecord domain={wanted || EXAMPLE} target={new URL(address).hostname} />
        </Box>
      </Dialog.Panel>
      <Dialog.Footer>
        <Dialog.Actions
          cancelLabel={t('common.cancel')}
          onCancel={onClose}
          confirmLabel={t('common.save')}
          onConfirm={save}
          busy={busy}
          disabled={!wanted}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

function DomainField({ draft }: Readonly<{ draft: DomainDraft }>) {
  const t = useT();
  const { typed, setTyped, problem, save } = draft;
  return (
    <Field.Root
      label={t('admin.plusDomainName')}
      error={problem ? t(PROBLEM[problem]) : undefined}
      value={typed}
      onValueChange={setTyped}
    >
      <Field.Input type="url" autoFocus placeholder={EXAMPLE} onSubmit={save} />
      <Field.Hint>{t('admin.plusDomainRule')}</Field.Hint>
    </Field.Root>
  );
}

function DomainRecord({ domain, target }: Readonly<{ domain: string; target: string }>) {
  const t = useT();
  return (
    <Box gap={12}>
      <Text variant="meta">{t('admin.plusDomainRecord')}</Text>
      <DataField.Root size="sm">
        <DataField.Label>{t('admin.plusName')}</DataField.Label>
        <DataField.Value>{domain}</DataField.Value>
      </DataField.Root>
      <Row between gap={12}>
        <DataField.Root size="sm">
          <DataField.Label>{t('admin.plusDomainTarget')}</DataField.Label>
          <DataField.Value>{target}</DataField.Value>
        </DataField.Root>
        <CopyButton value={target} iconOnly />
      </Row>
      <Text variant="meta" color="textDim">
        {t('admin.plusDomainProxy')}
      </Text>
    </Box>
  );
}

/** Takes the domain of their own away from the server, once an administrator is sure. */
export function PlusDetach() {
  const t = useT();
  const confirm = useConfirm();
  const { problem, tell } = useAsked(() => undefined);
  const { run, busy } = useAttach();
  const detach = async () => {
    const title = t('admin.plusDomainRemove');
    const message = t('admin.plusDomainRemoveHint');
    const cancelLabel = t('common.cancel');
    if (await confirm({ title, message, confirmLabel: title, cancelLabel, destructive: true })) {
      await tell(run({ domain: null }));
    }
  };
  return (
    <Box>
      <Row>
        <Button
          size="sm"
          variant="ghost"
          label={t('admin.plusDomainRemove')}
          disabled={busy}
          onPress={() => void detach()}
        />
      </Row>
      {problem ? <Note alarming>{t(PROBLEM[problem])}</Note> : null}
    </Box>
  );
}
