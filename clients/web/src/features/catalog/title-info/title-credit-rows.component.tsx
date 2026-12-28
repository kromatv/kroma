import { TITLE_EDIT_LIMITS } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Button, Combobox, type ComboboxDetails, Field, IconButton } from '@kromatv/ui/kit';
import { type ComponentType, useState } from 'react';
import {
  type CreditRow,
  type CreditsDraft,
  withoutPerson,
  withPerson,
  withRow,
} from '#web/features/catalog/title-info/title-credits-draft';
import { resetAction } from '#web/features/catalog/title-info/title-info-reset';
import { faceOf, personItems } from '#web/features/catalog/title-info/person-items';
import { usePeopleSearch } from '#web/features/catalog/title-info/use-name-suggestions.hook';
import type { HeldCredits } from '#web/features/catalog/title-info/use-credits.hook';

const WORDS = {
  cast: {
    label: 'titleInfo.cast',
    hint: 'titleInfo.castHint',
    name: 'titleInfo.actorName',
    remove: 'titleInfo.removeActor',
    add: 'titleInfo.addActor',
  },
  crew: {
    label: 'titleInfo.crew',
    hint: 'titleInfo.crewHint',
    name: 'titleInfo.crewName',
    remove: 'titleInfo.removeCrew',
    add: 'titleInfo.addCrew',
  },
} as const;

type Credits = keyof typeof WORDS;

type Put = (change: Partial<Pick<CreditRow, 'name' | 'role' | 'photo'>>) => void;

function usePersonSearch(put: Put) {
  const [query, setQuery] = useState('');
  const { people, loading } = usePeopleSearch(query);
  const change = (name: string, { reason }: ComboboxDetails) => {
    if (reason === 'pick') {
      put({ name, photo: people.find((person) => person.name === name)?.photoUrl ?? null });
      return;
    }
    setQuery(name);
    put({ name, photo: null });
  };
  return { people, loading, change };
}

function PersonName({ row, label, put }: Readonly<{ row: CreditRow; label: string; put: Put }>) {
  const t = useT();
  const { people, loading, change } = usePersonSearch(put);
  return (
    <Field.Root flex={1} hideLabel label={label}>
      <Combobox.Root
        value={row.name}
        onValueChange={change}
        filter={false}
        loading={loading}
        placeholder={t('titleInfo.actorNamePlaceholder')}
      >
        {row.photo ? (
          <Combobox.Value value={row.name}>
            <Combobox.Media src={faceOf(row.photo)} />
          </Combobox.Value>
        ) : null}
        {personItems(people, Combobox)}
      </Combobox.Root>
    </Field.Root>
  );
}

/** What a row holds beside its person's name: the part they play or their job,
 * in the `n`th row. */
export type RoleEntry = Readonly<{ n: number; value: string; onChange: (role: string) => void }>;

type Rows = Readonly<{
  credits: Credits;
  draft: CreditsDraft;
  onChange: (next: CreditsDraft) => void;
  role: ComponentType<RoleEntry>;
}>;

function PersonRow({
  credits,
  draft,
  onChange,
  role: Role,
  at,
  row,
}: Rows & Readonly<{ row: CreditRow; at: number }>) {
  const t = useT();
  const n = at + 1;
  const put: Put = (change) => onChange(withRow(draft, row.key, change));
  return (
    <Box row align="center" gap={12}>
      <PersonName row={row} label={t(WORDS[credits].name, { n })} put={put} />
      <Role n={n} value={row.role} onChange={(text) => put({ role: text })} />
      <IconButton
        variant="ghost"
        control="md"
        icon="x"
        label={t(WORDS[credits].remove, { n })}
        onPress={() => onChange(withoutPerson(draft, row.key))}
      />
    </Box>
  );
}

function PersonRows(rows: Rows) {
  const t = useT();
  const { credits, draft, onChange } = rows;
  return (
    <Box gap={10}>
      {draft.rows.map((row, at) => (
        <PersonRow key={row.key} {...rows} row={row} at={at} />
      ))}
      <Box row>
        <Button
          variant="ghost"
          size="sm"
          icon="plus"
          label={t(WORDS[credits].add)}
          disabled={draft.rows.length >= TITLE_EDIT_LIMITS[credits]}
          onPress={() => onChange(withPerson(draft))}
        />
      </Box>
    </Box>
  );
}

/** The cast or the crew a person writes for a film or a show: a row for each
 * person, with their photo, their name and what `role` draws, and a button
 * that adds one more up to what the server keeps. */
export function CreditsField({
  credits,
  held,
  role,
}: Pick<Rows, 'credits' | 'role'> & Readonly<{ held: HeldCredits }>) {
  const t = useT();
  const { draft, wasWritten, onChange, reset } = held;
  const { label, hint } = WORDS[credits];
  return (
    <Field.Root label={t(label)}>
      <PersonRows credits={credits} draft={draft} onChange={onChange} role={role} />
      {resetAction(t('titleInfo.reset'), draft.shown ? null : reset)}
      <Field.Hint>{t(wasWritten && draft.shown ? 'titleInfo.resetNote' : hint)}</Field.Hint>
    </Field.Root>
  );
}
