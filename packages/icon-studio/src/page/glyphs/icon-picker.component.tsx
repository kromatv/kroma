import { Box, Field, SegmentGroup, Spinner, Text } from '@kromatv/ui/kit';
import { use, useDeferredValue, useState } from 'react';
import { withGlyph } from '../../design/with-glyph';
import { iconifyDrawing } from '../../library/iconify';
import { type TablerIcons, tablerDrawing } from '../../library/tabler';
import { useIcon } from '../state/studio-context';
import { IconGrid } from './icon-grid.component';
import { type FoundIcons, type IconSource, useIconNames } from './icon-names.hook';

const SOURCES: readonly { source: IconSource; label: string }[] = [
  { source: 'tabler', label: 'Tabler' },
  { source: 'brands', label: 'Brands' },
  { source: 'all', label: 'All sets' },
];

function usePicking(tabler: TablerIcons) {
  const { design, change } = useIcon();
  const [trouble, setTrouble] = useState<string | null>(null);
  const pick = async (name: string) => {
    const drawing = tablerDrawing(tabler, name) ?? (await iconifyDrawing(name, fetch));
    if (drawing) {
      change((now) => withGlyph(now, drawing));
    }
    setTrouble(drawing ? null : `${name} has no drawing`);
  };
  return {
    chosen: design.glyph.kind === 'drawing' ? design.glyph.name : null,
    trouble,
    pick: (name: string) => {
      pick(name).catch((error: unknown) => setTrouble(String(error)));
    },
  };
}

function Found({ tabler, found }: Readonly<{ tabler: TablerIcons; found: FoundIcons }>) {
  const { chosen, trouble, pick } = usePicking(tabler);
  if ('waiting' in found) {
    return (
      <Box py={40} center>
        <Spinner label="Looking for icons" />
      </Box>
    );
  }
  const nothing = 'nothing' in found ? found.nothing : 'No icon goes by that name.';
  if ('nothing' in found || found.names.length === 0) {
    return (
      <Box py={24}>
        <Text variant="body" color="textDim">
          {nothing}
        </Text>
      </Box>
    );
  }
  return (
    <>
      {trouble ? (
        <Text variant="meta" color="danger">
          {trouble}
        </Text>
      ) : null}
      <IconGrid tabler={tabler} names={found.names} chosen={chosen} onPick={pick} />
    </>
  );
}

/** Finds an icon by its name or by what it shows, and puts it on the icon. */
export function IconPicker({ icons }: Readonly<{ icons: Promise<TablerIcons> }>) {
  const tabler = use(icons);
  const [source, setSource] = useState<IconSource>('tabler');
  const [query, setQuery] = useState('');
  const found = useIconNames(tabler, source, useDeferredValue(query));
  return (
    <Box flex minH={0} gap={12}>
      <Field.Root label="Search the icons" hideLabel value={query} onValueChange={setQuery}>
        <Field.Input icon="search" type="search" placeholder="bell, movie, download" />
      </Field.Root>
      <SegmentGroup.Root
        label="Where to look"
        size="sm"
        stretch
        value={source}
        onValueChange={setSource}
      >
        {SOURCES.map((where) => (
          <SegmentGroup.Item key={where.source} value={where.source}>
            <SegmentGroup.Label>{where.label}</SegmentGroup.Label>
          </SegmentGroup.Item>
        ))}
      </SegmentGroup.Root>
      <Found tabler={tabler} found={found} />
    </Box>
  );
}
