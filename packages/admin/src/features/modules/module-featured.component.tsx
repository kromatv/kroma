import type { StoreModule } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  Row,
  ScrollArea,
  styles,
  Text,
  useBreakpoint,
  Veil,
} from '@kromatv/ui/kit';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';
import { SHELF, shelfOf } from '#admin/features/modules/module-shelves';
import { rampOf, tintOf } from '#admin/features/modules/module-tint';

const COVER_ON_PHONE = 300;

interface CoverProps {
  m: StoreModule;
  lead: boolean;
  onOpen: () => void;
}

function CoverFoot({ m, name, lead }: Readonly<{ m: StoreModule; name: string; lead: boolean }>) {
  const t = useT();
  const state = m.installedVersion ? t('admin.modulesInstalled') : m.author;
  return (
    <Row gap={12} align="center">
      {lead ? null : <ModuleIcon src={m.icon} size={44} radius="lg" />}
      <Box flex minW={0}>
        <Text variant="label" color="white" lines={1}>
          {name}
        </Text>
        {state ? (
          <Text variant="meta" color="white/84" lines={1}>
            {state}
          </Text>
        ) : null}
      </Box>
    </Row>
  );
}

function Cover({ m, lead, onOpen }: Readonly<CoverProps>) {
  const t = useT();
  const { name, tagline } = moduleWords(m, useLocale());
  return (
    <Focusable label={name} onPress={onOpen} style={s.cover}>
      <Veil ramp={rampOf(tintOf(m.icon))} />
      {lead ? (
        <Box style={s.art}>
          <ModuleIcon src={m.icon} size={184} radius="largeDisc" />
        </Box>
      ) : null}
      <Box style={lead ? s.leadText : s.text}>
        <Box gap={6}>
          <Text variant="overline" color="white/84">
            {t(SHELF[shelfOf(m.category)].title)}
          </Text>
          <Text variant={lead ? 'heading' : 'title'} color="white" lines={lead ? 5 : 3}>
            {tagline ?? name}
          </Text>
        </Box>
        <CoverFoot m={m} name={name} lead={lead} />
      </Box>
    </Focusable>
  );
}

interface FeaturedProps {
  modules: readonly StoreModule[];
  onOpen: (id: string) => void;
}

function OnPhone({ modules, onOpen }: Readonly<FeaturedProps>) {
  return (
    <ScrollArea orientation="horizontal">
      <Row gap={12} align="stretch">
        {modules.map((m) => (
          <Box key={m.id} w={COVER_ON_PHONE} minH={208}>
            <Cover m={m} lead={false} onOpen={() => onOpen(m.id)} />
          </Box>
        ))}
      </Row>
    </ScrollArea>
  );
}

/** The few modules the front of the store shows large, each in its own
 *  colours: the first one leads, and on a phone they stand in a row that
 *  scrolls sideways. */
export function Featured({ modules, onOpen }: Readonly<FeaturedProps>) {
  const phone = useBreakpoint() === 'base';
  const [lead, ...others] = modules;
  if (!lead) {
    return null;
  }
  if (phone) {
    return <OnPhone modules={modules} onOpen={onOpen} />;
  }
  return (
    <Box style={s.wide}>
      <Box style={s.lead}>
        <Cover m={lead} lead onOpen={() => onOpen(lead.id)} />
      </Box>
      {others.length > 0 ? (
        <Box style={s.others}>
          {others.map((m) => (
            <Box key={m.id} style={s.other}>
              <Cover m={m} lead={false} onOpen={() => onOpen(m.id)} />
            </Box>
          ))}
        </Box>
      ) : null}
    </Box>
  );
}

const s = styles({
  cover: {
    grow: 1,
    radius: 'xl',
    overflow: 'hidden',
    ':hover': { opacity: 0.94 },
    ':press': { opacity: 0.88 },
  },
  text: { grow: 1, justify: 'space-between', gap: 20, p: 20 },
  leadText: { grow: 1, justify: 'space-between', gap: 20, p: 24, pe: 248 },
  art: { absolute: true, end: 32, top: 0, bottom: 0, justify: 'center', pointerEvents: 'none' },
  wide: { gap: 16, '@lg': { row: true, minH: 376 } },
  lead: { minH: 300, '@lg': { minH: 0, flex: 5 } },
  others: { row: true, gap: 16, '@lg': { row: false, flex: 3 } },
  other: { flex: 1, minH: 180, '@lg': { flex: 0, grow: 1 } },
});
