import { useT } from '@kromatv/ui';
import {
  ActionRow,
  Box,
  Button,
  Drawer,
  IconButton,
  Row,
  Text,
  useBreakpoint,
  useEntryDefaults,
} from '@kromatv/ui/kit';
import { createContext, type ReactNode, use, useState } from 'react';
import { useStepAtLeast } from '#admin/shared/console/step-at-least.hook';
import { useToolbarRoom } from '#admin/shared/console/toolbar-room';

type Placement = 'inline' | 'sheet';

const PlacementContext = createContext<Placement>('inline');

const GLYPH = 'adjustments-horizontal';
const HEADER_SHAPE = { diameter: 44, glyph: 20 };

interface ConsoleFiltersRootProps {
  active: number;
  onReset: () => void;
  says?: string;
  stacked?: boolean;
  inlineFrom?: 'md' | 'lg';
  children: ReactNode;
}

function CountPill({ active }: Readonly<{ active: number }>) {
  return (
    <Box minW={18} h={18} px={5} radius="pill" bg="accent" center pointerEvents="none">
      <Text variant="meta" color="accentInk" lines={1}>
        {active}
      </Text>
    </Box>
  );
}

interface OpenerProps {
  active: number;
  says?: string;
  onPress: () => void;
}

function GlyphOpener({ active, onPress }: Readonly<OpenerProps>) {
  const t = useT();
  const { size } = useEntryDefaults();
  const shape = useToolbarRoom() === 'header' ? HEADER_SHAPE : { control: size };
  return (
    <Box shrink={0}>
      <IconButton
        variant="glass"
        {...shape}
        icon={GLYPH}
        active={active > 0}
        label={
          active > 0
            ? t('admin.toolbar.filtersActive', { amount: active })
            : t('admin.toolbar.filters')
        }
        onPress={onPress}
      />
      {active > 0 ? (
        <Box absolute top={-4} end={-4} pointerEvents="none">
          <CountPill active={active} />
        </Box>
      ) : null}
    </Box>
  );
}

function Opener({ active, says, onPress }: Readonly<OpenerProps>) {
  const t = useT();
  const { size } = useEntryDefaults();
  const phone = useBreakpoint() === 'base';
  if (useToolbarRoom() !== 'roomy') {
    return <GlyphOpener active={active} onPress={onPress} />;
  }
  return (
    <Button
      variant="glass"
      size={phone ? 'sm' : size}
      icon={GLYPH}
      label={says ?? t('admin.toolbar.filters')}
      onPress={onPress}
    >
      {active > 0 ? <CountPill active={active} /> : null}
    </Button>
  );
}

interface SheetProps extends ConsoleFiltersRootProps {
  open: boolean;
  onClose: () => void;
}

function FilterSheet({ open, onClose, active, onReset, children }: Readonly<SheetProps>) {
  const t = useT();
  const title = t('admin.toolbar.filters');
  return (
    <Drawer.Root open={open} onClose={onClose} side="bottom" title={title}>
      <Drawer.Header>
        <Row align="center" justify="space-between" gap={12}>
          <Text variant="h2">{title}</Text>
          <Drawer.Close />
        </Row>
      </Drawer.Header>
      <PlacementContext value="sheet">
        <Box gap={22}>{children}</Box>
      </PlacementContext>
      <Drawer.Footer>
        <ActionRow>
          <Button
            variant="ghost"
            label={t('admin.toolbar.reset')}
            disabled={active === 0}
            onPress={onReset}
          />
          <Button label={t('admin.toolbar.show')} onPress={onClose} />
        </ActionRow>
      </Drawer.Footer>
    </Drawer.Root>
  );
}

function Inline({
  stacked = false,
  children,
}: Readonly<Pick<ConsoleFiltersRootProps, 'stacked' | 'children'>>) {
  if (stacked) {
    return <Box gap={12}>{children}</Box>;
  }
  return (
    <Row wrap gap={10} align="center" maxW="100%">
      {children}
    </Row>
  );
}

function Root({
  active,
  onReset,
  says,
  stacked,
  inlineFrom = 'md',
  children,
}: Readonly<ConsoleFiltersRootProps>) {
  const [open, setOpen] = useState(false);
  if (useStepAtLeast(inlineFrom)) {
    return <Inline stacked={stacked}>{children}</Inline>;
  }
  return (
    <>
      <Opener active={active} says={says} onPress={() => setOpen(true)} />
      <FilterSheet open={open} onClose={() => setOpen(false)} active={active} onReset={onReset}>
        {children}
      </FilterSheet>
    </>
  );
}

/** One filter: its control alone in the row where there is room, and under
 *  its `label` in the phone's sheet. */
function Item({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  if (use(PlacementContext) === 'inline') {
    return children;
  }
  return (
    <Box gap={10}>
      <Text variant="overline" color="textDim">
        {label}
      </Text>
      {children}
    </Box>
  );
}

/** A console page's filters. From the `inlineFrom` breakpoint (`md` unless
 *  told) they sit in a row of their own, or one line each when `stacked`;
 *  below it one button stands for them, counting the `active` ones, and opens
 *  a sheet that holds them with a way back to `onReset`'s defaults. The button
 *  reads "Filters", or what `says` names, such as the period shown. Each
 *  filter is a `ConsoleFilters.Item`. */
export const ConsoleFilters = { Root, Item };
