import { formatDay, type ModuleNote } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Button, Section, Text } from '@kromatv/ui/kit';
import { useState } from 'react';

const SHOWN = 2;

function Note({ date, text }: Readonly<ModuleNote>) {
  return (
    <Box gap={2}>
      <Text variant="meta" color="textDim">
        {formatDay(date, useLocale())}
      </Text>
      <Text variant="body">{text}</Text>
    </Box>
  );
}

/** What changed in a module, the newest first: the last two, and the ones
 *  before on request. Nothing for a module that tells of no change. */
export function ModuleNews({ notes }: Readonly<{ notes: readonly ModuleNote[] }>) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (notes.length === 0) {
    return null;
  }
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.moduleStore.news')}</Section.Title>
        {notes.length > SHOWN && !all ? (
          <Button
            variant="ghost"
            size="sm"
            label={t('admin.moduleStore.seeAll')}
            onPress={() => setAll(true)}
          />
        ) : null}
      </Section.Header>
      <Box gap={14}>
        {(all ? notes : notes.slice(0, SHOWN)).map((note) => (
          <Note key={note.date} date={note.date} text={note.text} />
        ))}
      </Box>
    </Section.Root>
  );
}
