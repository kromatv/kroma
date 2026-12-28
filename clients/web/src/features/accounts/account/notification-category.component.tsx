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
import { Box, Focusable, Icon, type IconName, IconWell, ListRow, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { CHANNELS, ChannelToggles } from '#web/features/accounts/account/channel-toggles.component';

const WELL = 34;
const MARK = 18;

const CATEGORY_ICON: Record<CategoryId, IconName> = {
  requests: 'inbox',
  media: 'sparkles',
  reports: 'flag',
  downloads: 'download',
  system: 'server',
};

const s = styles({
  cover: {
    position: 'absolute',
    top: 0,
    end: 0,
    bottom: 0,
    start: 0,
    ':hover': { bg: 'surface3' },
    ':focus': { bg: 'accentSoft' },
  },
  line: { rowGap: 10, columnGap: 14 },
  words: { minWidth: 150, flexGrow: 1, flexBasis: 150, gap: 2 },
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
  const count = section.types.length;
  const kinds = setIndividually(section) ? 'notifications.kindsMixed' : 'notifications.kinds';
  return (
    <Box pointerEvents="none" style={s.words}>
      <ListRow.Label>{name}</ListRow.Label>
      {count > 0 ? <ListRow.Hint>{t(kinds, { count })}</ListRow.Hint> : null}
    </Box>
  );
}

function OpenerCover({ opener, name }: Readonly<{ opener: Opener; name: string }>) {
  const t = useT();
  return (
    <Focusable
      style={s.cover}
      label={t('notifications.kindsToggle', { category: name })}
      expanded={opener.open}
      onPress={opener.toggle}
    />
  );
}

function OpenerMark({ open }: Readonly<Pick<Opener, 'open'>>) {
  return (
    <Box pointerEvents="none">
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={MARK} color="textMuted" />
    </Box>
  );
}

function CategoryChannels({
  category: { section, saving, save },
  name,
}: Readonly<{ category: CategoryProps; name: string }>) {
  const { category } = section.category;
  return (
    <Box row wrap align="center" pointerEvents="box-none" style={s.line}>
      <CategoryWords section={section} name={name} />
      <ChannelToggles
        name={name}
        reach={(channel) => channelReach(section, channel)}
        disabled={saving === category}
        onSwitch={(channel, on) => save(category, sectionSwitched(section, channel, on))}
      />
    </Box>
  );
}

function CategoryRow({
  category,
  opener,
}: Readonly<{ category: CategoryProps; opener: Opener | null }>) {
  const id = category.section.category.category;
  const name = useT()(NOTIFICATION_CATEGORY_LABEL[id]);
  return (
    <Box>
      {opener ? <OpenerCover opener={opener} name={name} /> : null}
      <ListRow.Line>
        <ListRow.Leading>
          <Box pointerEvents="none">
            <IconWell name={CATEGORY_ICON[id]} size="sm" />
          </Box>
        </ListRow.Leading>
        <CategoryChannels category={category} name={name} />
        {opener ? (
          <ListRow.Trailing>
            <OpenerMark open={opener.open} />
          </ListRow.Trailing>
        ) : null}
      </ListRow.Line>
    </Box>
  );
}

function CategoryKinds({ section, saving, save }: Readonly<CategoryProps>) {
  return section.types.map((kind) => (
    <ListRow.Line key={kind.type}>
      <ListRow.Leading>
        <Box w={WELL} />
      </ListRow.Leading>
      <Box row wrap align="center" style={s.line}>
        <Box style={s.words}>
          <ListRow.Hint>{kind.label}</ListRow.Hint>
        </Box>
        <ChannelToggles
          name={kind.label}
          reach={(channel) => ({ on: kind[channel] ? 1 : 0, of: 1 })}
          disabled={saving === kind.type || saving === section.category.category}
          onSwitch={(channel, on) => save(kind.type, typeSwitched(kind, { [channel]: on }))}
        />
      </Box>
      <ListRow.Trailing>
        <Box w={MARK} />
      </ListRow.Trailing>
    </ListRow.Line>
  ));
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
