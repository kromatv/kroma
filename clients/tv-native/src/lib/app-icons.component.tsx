import { AppIconPicker } from '@kromatv/app-icons';
import { WIDE_PICTURES } from '@kromatv/app-icons/wide';
import type { ComponentProps } from 'react';

const APPLE_TV_ICON = 5 / 3;

/** Every icon a person can give the app on this television. */
export function AppIcons({ entry }: Readonly<Pick<ComponentProps<typeof AppIconPicker>, 'entry'>>) {
  return <AppIconPicker pictures={WIDE_PICTURES} aspect={APPLE_TV_ICON} entry={entry} />;
}
