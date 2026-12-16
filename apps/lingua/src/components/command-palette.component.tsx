import { useBreakpoint } from '@kromatv/ui/kit';
import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Kbd } from '@kromatv/ui/kit/atoms/kbd';
import { Command, type CommandItem } from '@kromatv/ui/kit/organisms/command';
import { useState } from 'react';
import { KeyHint } from '#site/components/key-hint.component';
import type { CommandRegistry, LinguaCommand } from '#site/lib/command-registry';
import { usePaletteCommands } from '#site/lib/use-palette-commands.hook';

function itemOf({ run: _run, ...command }: LinguaCommand): CommandItem {
  return { ...command, actions: [{ id: 'run', label: command.verb ?? 'Open' }] };
}

function Footer() {
  const wide = useBreakpoint() !== 'base';
  return (
    <Command.Footer>
      {wide ? (
        <Row gap={14} align="center">
          <KeyHint label="move" labelGap={3}>
            <Kbd icon="arrow-up" />
            <Kbd icon="arrow-down" />
          </KeyHint>
          <KeyHint label="close" labelGap={3}>
            <Kbd>esc</Kbd>
          </KeyHint>
        </Row>
      ) : null}
      <Box flex />
      <Command.Primary />
    </Command.Footer>
  );
}

/** The command menu's sheet: the page's own rows, messages of its language, every project and language, and Lingua's actions. */
export function CommandPalette({
  registry,
  onClose,
}: Readonly<{ registry: CommandRegistry; onClose: () => void }>) {
  const [query, setQuery] = useState('');
  const { byId, searching } = usePaletteCommands(registry, query);
  return (
    <Command.Root
      modal
      closeLabel="Close the command menu"
      items={[...byId.values()].map(itemOf)}
      query={query}
      onQueryChange={setQuery}
      onSelect={(item) => void byId.get(item.id)?.run()}
      onClose={onClose}
    >
      <Command.Input
        label="Search Lingua"
        placeholder={
          searching
            ? 'Search messages, languages, actions…'
            : 'Search projects, languages, actions…'
        }
      />
      <Command.List />
      <Command.Empty>Nothing matches. Try a key, a word of the text, or a language.</Command.Empty>
      <Footer />
    </Command.Root>
  );
}
