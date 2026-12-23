import { useT } from '__SDK__';
import { Button, EmptyState, Field, InputGroup, ListRow, PageHeader } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type Note, useAdd, useList, useRemove } from './api.gen';

export default function __PAGE__() {
  const t = useT();
  const notes = useList();

  return (
    <>
      <PageHeader.Root mb={24}>
        <PageHeader.Title>{t('page.title')}</PageHeader.Title>
      </PageHeader.Root>
      <NewNote />
      {notes.length === 0 ? (
        <EmptyState.Root icon="pencil">
          <EmptyState.Title>{t('page.empty')}</EmptyState.Title>
        </EmptyState.Root>
      ) : (
        <ListRow.Group>
          {notes.map((note) => (
            <NoteRow key={note.id} note={note} />
          ))}
        </ListRow.Group>
      )}
    </>
  );
}

function NoteRow({ note }: { note: Note }) {
  const t = useT();
  const remove = useRemove();

  return (
    <ListRow.Root chevron={false}>
      <ListRow.Label>{note.body}</ListRow.Label>
      <ListRow.Hint>{t('page.by', { name: note.author })}</ListRow.Hint>
      <ListRow.Trailing>
        <Button
          label={t('page.remove')}
          variant="ghost"
          onPress={() => void remove.run({ id: note.id })}
          disabled={remove.busy}
        />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

function NewNote() {
  const t = useT();
  const add = useAdd();
  const [body, setBody] = useState('');

  const save = async () => {
    if (await add.run({ body })) {
      setBody('');
    }
  };

  return (
    <Field.Root label={t('page.new')} error={add.error ?? undefined} mb={24}>
      <InputGroup.Root label={t('page.new')}>
        <InputGroup.Input value={body} onValueChange={setBody} onSubmit={() => void save()} />
        <InputGroup.Addon align="inline-end">
          <InputGroup.Button
            label={t('page.add')}
            disabled={body === '' || add.busy}
            onPress={() => void save()}
          />
        </InputGroup.Addon>
      </InputGroup.Root>
    </Field.Root>
  );
}
