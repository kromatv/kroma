import { useT } from '@kromatv/ui';
import {
  AvatarPicker,
  Box,
  type FocusHandle,
  styles,
  Text,
  type TextProps,
  useEntryDefaults,
} from '@kromatv/ui/kit';
import type { RefObject } from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import { canShowIconLate } from './app-icon.ts';
import { APP_ICON_GROUPS, type AppIconId, isAppIcon } from './icons.ts';
import { useAppIcon } from './use-app-icon.hook';

export type AppIconPictures = Readonly<Record<AppIconId, ImageSourcePropType>>;

interface AppIconPickerProps {
  pictures: AppIconPictures;
  /** The pictures' width over their height. */
  aspect: number;
  /** Takes the focus to the icon the app has. */
  entry?: RefObject<FocusHandle | null>;
}

/** Every icon the app can have on this device. The one chosen is the app's at once. */
export function AppIconPicker({ pictures, aspect, entry }: Readonly<AppIconPickerProps>) {
  const t = useT();
  const { icon, isRefused, change } = useAppIcon();
  if (!icon) {
    return null;
  }
  return (
    <Box gap={24}>
      {isRefused ? <Notice color="danger">{t('appIcon.refused')}</Notice> : null}
      {canShowIconLate ? <Notice color="textDim">{t('appIcon.late')}</Notice> : null}
      <AvatarPicker.Root
        label={t('appIcon.title')}
        aspect={aspect}
        value={icon}
        onValueChange={(next) => {
          if (isAppIcon(next)) {
            void change(next);
          }
        }}
      >
        {APP_ICON_GROUPS.map((group) => (
          <IconGroup key={group.label} {...group} pictures={pictures} worn={icon} entry={entry} />
        ))}
      </AvatarPicker.Root>
    </Box>
  );
}

function Notice({ color, children }: Readonly<Pick<TextProps, 'color' | 'children'>>) {
  const { size } = useEntryDefaults();
  return (
    <Text variant={size === 'tv' ? 'labelTv' : 'body'} color={color}>
      {children}
    </Text>
  );
}

type IconGroupProps = (typeof APP_ICON_GROUPS)[number] &
  Omit<AppIconPickerProps, 'aspect'> & { worn: AppIconId };

function IconGroup({ label, icons, pictures, worn, entry }: Readonly<IconGroupProps>) {
  const t = useT();
  return (
    <AvatarPicker.Group>
      <AvatarPicker.GroupLabel>{t(label)}</AvatarPicker.GroupLabel>
      {icons.map((icon) => (
        <AvatarPicker.Item
          key={icon.id}
          value={icon.id}
          label={t(icon.label)}
          focusHandle={icon.id === worn ? entry : undefined}
        >
          <Image source={pictures[icon.id]} style={s.picture} />
        </AvatarPicker.Item>
      ))}
    </AvatarPicker.Group>
  );
}

const s = styles({ picture: { w: '100%', h: '100%' } });
