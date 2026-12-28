import { typeSpec as textRoles } from '#ui/core/tokens';

import type { ReactNode } from 'react';
import { ScrollView, useWindowDimensions } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { Field } from '#ui/components/molecules/field';
import { styles } from '#ui/core';
import { useCommand } from './command-context.hook';
import { type CommandItem, type CommandSection, METRICS } from './command-list';

import { CommandRow, GUTTER } from './command-row.component';
import { useCursorScroll } from './use-cursor-scroll.hook';

interface CommandInputProps {
  placeholder?: string;
  /** What the field says inside a row's own list, where `placeholder` would promise
   *  more than the list holds. Left out, `placeholder`. */
  listPlaceholder?: string;
  /** The accessible name of the field. Give it something the control that
   *  opened the palette does not also say. */
  label?: string;
}

const AROUND_LIST = 208;

/** How tall the list is drawn in this window. */
function useListHeight(): number {
  const { height } = useWindowDimensions();
  return Math.min(METRICS.maxHeight, Math.max(METRICS.tallRow * 2, height - AROUND_LIST));
}

/** The one thing a palette can be typed into, between the way back out of a row's own
 *  list while one is shown and the button that closes the palette. */
function Input({ placeholder, listPlaceholder, label = 'Search' }: Readonly<CommandInputProps>) {
  const { query, setQuery, sections, choose, page, close, closeLabel } = useCommand('Input');
  return (
    <Box row align="center" gap={10} ps={GUTTER} pe={8} style={s.rule}>
      {page ? <Back page={page} /> : null}
      <Box flex>
        <Field.Root label={label} hideLabel>
          <Field.Input
            value={query}
            onValueChange={setQuery}
            onSubmit={() => choose(firstOf(sections))}
            placeholder={page ? (listPlaceholder ?? placeholder) : placeholder}
            physicalKeyboard
            autoFocus
            icon={page ? undefined : 'search'}
            // No fill, edge or ring: the dialog's own corners would clip them.
            flat
            ps={6}
            pe={0}
            py={14}
            gap={16}
            textStyle={s.entry}
          />
        </Field.Root>
      </Box>
      <IconButton icon="x" variant="ghost" diameter={32} label={closeLabel} onPress={close} />
    </Box>
  );
}

function Back({ page }: Readonly<{ page: CommandItem }>) {
  const { back, backLabel } = useCommand('Input');
  return (
    <Focusable label={backLabel} ring={false} onPress={back} style={s.back}>
      <Icon name="arrow-left" size={14} color="textMuted" />
      <Text variant="meta" color="textMuted" lines={1} style={s.backLabel}>
        {page.label}
      </Text>
    </Focusable>
  );
}

function firstOf(sections: readonly CommandSection[]): CommandItem | undefined {
  return sections[0]?.items[0];
}

/** The scrolling list of results, one height whatever it holds, so the footer stays
 * put while typing. Renders nothing while the query matches nothing, which is when a
 * `<Command.Empty>` beside it takes the same space. */
function List() {
  const { sections, query, cursor, selected, point, choose, scroll, shown } = useCommand('List');
  const scroller = useCursorScroll(scroll, METRICS.maxHeight);
  const height = useListHeight();

  if (shown === 0) {
    return null;
  }

  return (
    <ScrollView
      {...scroller}
      style={{ height }}
      contentContainerStyle={s.listBody}
      showsVerticalScrollIndicator={false}
    >
      {sections.map((section, index) => (
        <Box key={section.title || `run-${index}`}>
          {section.title ? (
            <Box h={METRICS.heading} justify="flex-end" px={GUTTER - METRICS.pad} pb={6}>
              <Text variant="overline" color="textDim">
                {section.title}
              </Text>
            </Box>
          ) : null}
          {section.items.map((item) => (
            <CommandRow
              key={item.id}
              item={item}
              query={query}
              open={item.id === selected}
              cursor={item.id === cursor}
              onHover={point}
              onPress={choose}
            />
          ))}
          {index === sections.length - 1 ? null : <Box h={METRICS.sectionGap} />}
        </Box>
      ))}
    </ScrollView>
  );
}

/** What the list shows when the query matches nothing. */
function Empty({ children }: Readonly<{ children?: ReactNode }>) {
  const { shown } = useCommand('Empty');
  const height = useListHeight();
  if (shown > 0) {
    return null;
  }
  return (
    <Box h={height} center>
      <Text variant="meta" color="textDim">
        {children}
      </Text>
    </Box>
  );
}

/** The row under the list: the shortcut hints and the tally. Compose it from
 * `<Kbd>` and `<Text>`; `useCommandResults()` is how something inside it reads
 * how many rows are showing. */
function Footer({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <Box row align="center" gap={16} h={FOOTER_HEIGHT} ps={GUTTER} pe={8} style={s.ruleTop}>
      {children}
    </Box>
  );
}

const FOOTER_HEIGHT = 48;

const s = styles({
  back: {
    row: true,
    align: 'center',
    gap: 6,
    h: 28,
    ps: 8,
    pe: 10,
    maxW: 220,
    shrink: 0,
    radius: 'sm',
    bg: 'tint/7',
    ':hover': { bg: 'tint/12' },
    ':focus': { bg: 'tint/12' },
  },
  rule: { borderBottomWidth: 1, borderBottomColor: 'border' },
  ruleTop: { borderTopWidth: 1, borderTopColor: 'border' },
  listBody: { p: METRICS.pad },
  entry: { fontSize: textRoles.label.size, fontWeight: '500' },
  backLabel: { fontWeight: '600' },
});

export type { CommandInputProps };
export { Empty, Footer, Input, List, useListHeight };
