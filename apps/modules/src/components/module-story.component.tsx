import { type ModuleNote, moduleNews } from '@kromatv/core';
import { Column } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Section } from '@kromatv/ui/kit/molecules/section';
import { useState } from 'react';
import { dayOf } from '#site/lib/facts';
import type { ListedModule } from '#site/lib/listed-module';

const SHOWN = 2;

function Note({ date, text }: Readonly<ModuleNote>) {
  return (
    <Column gap={2}>
      <Text variant="meta" color="textDim">
        {dayOf(date)}
      </Text>
      <Text>{text}</Text>
    </Column>
  );
}

function News({ notes }: Readonly<{ notes: readonly ModuleNote[] }>) {
  const [all, setAll] = useState(false);
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title size="shelf">What's new</Section.Title>
        {notes.length > SHOWN && !all ? (
          <Button variant="ghost" size="sm" label="See all" onPress={() => setAll(true)} />
        ) : null}
      </Section.Header>
      {(all ? notes : notes.slice(0, SHOWN)).map((note) => (
        <Note key={note.date} date={note.date} text={note.text} />
      ))}
    </Section.Root>
  );
}

/** What a module does, and what changed in it lately. */
export function ModuleStory({ module }: Readonly<{ module: ListedModule }>) {
  const notes = moduleNews(module, 'en');
  return (
    <>
      {module.description ? (
        <Section.Root>
          <Section.Header>
            <Section.Title size="shelf">About</Section.Title>
          </Section.Header>
          <Text>{module.description}</Text>
        </Section.Root>
      ) : null}
      {notes.length > 0 ? <News notes={notes} /> : null}
    </>
  );
}
