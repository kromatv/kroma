import { useFormat, useT } from '@kromatv/sdk';
import {
  EmptyState,
  Field,
  InputGroup,
  PageHeader,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { type Seen, useList, useWrite } from './api.gen';

export default function DiaryPage() {
  const t = useT();
  const films = useList();

  return (
    <>
      <PageHeader.Root mb={24}>
        <PageHeader.Title>{t('page.title')}</PageHeader.Title>
      </PageHeader.Root>
      {films.length === 0 ? (
        <EmptyState.Root icon="notebook">
          <EmptyState.Title>{t('page.empty')}</EmptyState.Title>
        </EmptyState.Root>
      ) : (
        films.map((film) => <Entry key={film.id} film={film} />)
      )}
    </>
  );
}

function Entry({ film }: { film: Seen }) {
  const t = useT();
  const format = useFormat();
  const write = useWrite();
  const [text, setText] = useState(film.note);
  const save = () => void write.run({ id: film.id, text });

  return (
    <Field.Root
      label={film.title}
      error={write.error ? t('page.notSaved') : undefined}
      mb={24}
    >
      <InputGroup.Root label={t('page.note')}>
        <InputGroup.Input
          value={text}
          onValueChange={setText}
          onSubmit={save}
        />
        <InputGroup.Addon align="inline-end">
          <InputGroup.Button
            label={t('page.save')}
            disabled={text === film.note || write.busy}
            onPress={save}
          />
        </InputGroup.Addon>
      </InputGroup.Root>
      <Field.Hint>{format.elapsed(film.seenAt)}</Field.Hint>
    </Field.Root>
  );
}
