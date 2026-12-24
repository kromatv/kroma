import type {
  NotificationCategory as CategoryId,
  PrefsUpdate,
} from '@kromatv/client/notifications';
import {
  channelReach,
  NOTIFICATION_CATEGORY_LABEL,
  type PrefsSection,
  sectionSwitched,
  typeSwitched,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  CONTROL,
  Focusable,
  Icon,
  type IconName,
  IconWell,
  styles,
  sv,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { CHANNELS, ChannelToggles } from '#web/features/accounts/account/channel-toggles.component';

const ROW = CONTROL.md;
const KIND_INDENT = 48;
const KIND_OUTDENT = 32;

const CATEGORY_ICON: Record<CategoryId, IconName> = {
  requests: 'inbox',
  media: 'sparkles',
  reports: 'flag',
  downloads: 'download',
  system: 'server',
};

const cover = sv({
  base: {
    position: 'absolute',
    top: 0,
    end: 0,
    bottom: 0,
    start: 0,
    _hover: { bg: 'surface3' },
    _focus: { bg: 'accentSoft' },
  },
});

const sDefinition = styles({
  line: { rowGap: 10, columnGap: 14 },
  words: { minWidth: 150, flexGrow: 1, flexBasis: 150 },
  name: { fontSize: ROW.fontSize, lineHeight: ROW.line, fontWeight: '700' },
  kinds: { rowGap: 12 },
});

export interface CategoryProps {
  section: PrefsSection;
  /** The category or the kind being saved, whose toggles wait. */
  saving: string | null;
  save: (key: string, update: PrefsUpdate) => void;
}

interface Opener {
  open: boolean;
  toggle: () => void;
}

const setIndividually = (section: PrefsSection) =>
  CHANNELS.some((channel) => {
    const { on, of } = channelReach(section, channel);
    return on > 0 && on < of;
  });

function CategoryWords({ section, name }: Readonly<{ section: PrefsSection; name: string }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const count = section.types.length;
  const kinds = setIndividually(section) ? 'notifications.kindsMixed' : 'notifications.kinds';
  return (
    <Box pointerEvents="none" style={s.words}>
      <Text style={s.name}>{name}</Text>
      {count > 0 ? (
        <Text variant="meta" color="textDim">
          {t(kinds, { count })}
        </Text>
      ) : null}
    </Box>
  );
}

function OpenerCover({ opener, name }: Readonly<{ opener: Opener; name: string }>) {
  const t = useT();
  return (
    <Focusable
      sv={cover}
      label={t('notifications.kindsToggle', { category: name })}
      expanded={opener.open}
      onPress={opener.toggle}
    />
  );
}

function OpenerMark({ open }: Readonly<Pick<Opener, 'open'>>) {
  return (
    <Box pointerEvents="none">
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="textMuted" />
    </Box>
  );
}

function CategoryRow({
  category: { section, saving, save },
  opener,
}: Readonly<{ category: CategoryProps; opener: Opener | null }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const { category } = section.category;
  const name = t(NOTIFICATION_CATEGORY_LABEL[category]);
  return (
    <Box row align="center" px={ROW.px} py={ROW.py} gap={ROW.gap} minH={ROW.height}>
      {opener ? <OpenerCover opener={opener} name={name} /> : null}
      <Box pointerEvents="none">
        <IconWell name={CATEGORY_ICON[category]} size="sm" />
      </Box>
      <Box row wrap flex minW={0} align="center" pointerEvents="box-none" style={s.line}>
        <CategoryWords section={section} name={name} />
        <ChannelToggles
          name={name}
          reach={(channel) => channelReach(section, channel)}
          disabled={saving === category}
          onSwitch={(channel, on) => save(category, sectionSwitched(section, channel, on))}
        />
      </Box>
      {opener ? <OpenerMark open={opener.open} /> : null}
    </Box>
  );
}

function CategoryKinds({ section, saving, save }: Readonly<CategoryProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box
      px={ROW.px}
      pb={ROW.py + 4}
      ps={ROW.px + KIND_INDENT}
      pe={ROW.px + KIND_OUTDENT}
      style={s.kinds}
    >
      {section.types.map((kind) => (
        <Box key={kind.type} row wrap align="center" style={s.line}>
          <Text variant="meta" color="textMuted" style={s.words}>
            {kind.label}
          </Text>
          <ChannelToggles
            name={kind.label}
            reach={(channel) => ({ on: kind[channel] ? 1 : 0, of: 1 })}
            disabled={saving === kind.type || saving === section.category.category}
            onSwitch={(channel, on) => save(kind.type, typeSwitched(kind, { [channel]: on }))}
          />
        </Box>
      ))}
    </Box>
  );
}

/** One category of notifications: a row that says for each channel how many of
 *  its kinds arrive that way, and the kinds themselves once it is opened. */
export function NotificationCategory(category: Readonly<CategoryProps>) {
  const [open, setOpen] = useState(false);
  const opener = { open, toggle: () => setOpen((was) => !was) };
  const hasKinds = category.section.types.length > 0;
  return (
    <>
      <CategoryRow category={category} opener={hasKinds ? opener : null} />
      {open ? <CategoryKinds {...category} /> : null}
    </>
  );
}
