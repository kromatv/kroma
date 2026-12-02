import type { Translate } from '@kromatv/i18n';
import type { ThemeAudio } from '@kromatv/ui';
import type { MoreEntry } from '#tv/features/catalog/detail/title-more.component';

/** The More entry that mutes or plays a series' theme song again, while one
 *  is playing on its page. */
export function themeEntry(t: Translate, theme: ThemeAudio): MoreEntry | null {
  if (!theme.active) {
    return null;
  }
  return {
    key: 'theme',
    icon: theme.muted ? 'volume' : 'volume-off',
    label: t(theme.muted ? 'content.unmuteTheme' : 'content.muteTheme'),
    onSelect: theme.toggle,
  };
}
