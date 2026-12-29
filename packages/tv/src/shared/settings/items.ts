// `level` says where a value lives: `device` in the browser's storage, `shell` in the desktop
// shell's config file, `account` on the server. A `choice` with fewer than two values hides
// itself.

import { type FlagKey, type FlagValues, isFlagOn } from '@kromatv/client/flags';
import type { Locale, MessageKey, Translate } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

export type SettingsLevel = 'device' | 'shell' | 'account';

/** Icon slot: a name from the kit's generated glyph set (see its registry). */
export type RowIcon = IconName;

interface BaseItem {
  id: string;
  icon: RowIcon;
  label: MessageKey;
  available?: () => boolean;
  /** The feature it is a setting of: an account without it has no row. */
  flag?: FlagKey;
}

/** `cycle` steps to the next value in place; `list` opens a dialog instead,
 * for a choice too long to cycle through (e.g. the full language list);
 * `language` opens the kit's language picker, for the interface language. */
export type ChoicePick = 'cycle' | 'list' | 'language';

export interface ChoiceItem extends BaseItem {
  kind: 'choice';
  level: SettingsLevel;
  options: (t: Translate, locale: Locale) => readonly string[];
  valueLabel: (value: string) => MessageKey;
  valueText?: (t: Translate, value: string) => string;
  /** Named `use*` because it IS a hook, and the renderer calls it through this
   *  property: React Compiler only leaves a call alone when the name reads as
   *  one, and memoizes `item.use()` on `item` - a module constant - which
   *  freezes the row's value for the life of the screen. */
  useValue: () => readonly [string, (value: string) => void];
  pick?: ChoicePick;
  /** How the value reads in its group's one-line summary, given as `{value}`.
   *  Left out, the value label stands alone. */
  summary?: MessageKey;
}

export interface ToggleItem extends BaseItem {
  kind: 'toggle';
  level: SettingsLevel;
  useValue: () => readonly [boolean, (value: boolean) => void];
}

export type SettingsItem = ChoiceItem | ToggleItem;

/** Whether the platform has the item, and the account the feature it belongs to. */
export function isItemAvailable(item: SettingsItem, flags: FlagValues | undefined): boolean {
  return (!item.available || item.available()) && (!item.flag || isFlagOn(item.flag, flags));
}

/** What menus accept: items plus falsy entries from inline `cond && item`. */
export type SettingsEntry = SettingsItem | false | null | undefined;

/** Declare a one-of-N setting. Typed on its value union at the declaration;
 * erased to `string` inside the item because the renderer only ever feeds back
 * values it obtained from `options()`, so the narrowing casts are safe. */
export function choiceItem<T extends string>(
  spec: BaseItem & {
    level: SettingsLevel;
    options: (t: Translate, locale: Locale) => readonly T[];
    valueLabel: (value: T) => MessageKey;
    valueText?: (t: Translate, value: T) => string;
    useValue: () => readonly [T, (value: T) => void];
    pick?: ChoicePick;
    summary?: MessageKey;
  },
): SettingsItem {
  const { options, valueLabel, valueText, useValue, ...base } = spec;
  return {
    kind: 'choice',
    ...base,
    options,
    valueLabel: (value) => valueLabel(value as T),
    valueText: valueText && ((t, value) => valueText(t, value as T)),
    useValue: () => {
      const [value, set] = useValue();
      return [value, set as (value: string) => void] as const;
    },
  };
}

export function choiceValueText(item: ChoiceItem, t: Translate, value: string): string {
  return item.valueText ? item.valueText(t, value) : t(item.valueLabel(value));
}

export function toggleItem(spec: Omit<ToggleItem, 'kind'>): SettingsItem {
  return { kind: 'toggle', ...spec };
}
