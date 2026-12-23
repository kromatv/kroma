import { useT } from '__SDK__';
import { Button, EmptyState, Field, InputGroup, ListRow, PageHeader } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdd, useList, useRemove } from './api.gen';

export default function __PAGE__() {
  const t = useT();
  const notes = useList();
  const remove = useRemove();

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
            <ListRow.Root key={note.id} chevron={false}>
              <ListRow.Label>{note.body}</ListRow.Label>
              <ListRow.Hint>{t('page.by', { name: note.author })}</ListRow.Hint>
              <ListRow.Trailing>
                <Button
                  label={t('page.remove')}
                  variant="ghost"
                  onPress={() => void remove.run({ id: note.id })}
                />
              </ListRow.Trailing>
            </ListRow.Root>
          ))}
        </ListRow.Group>
      )}
    </>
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
