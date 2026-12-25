import { directionOf } from '@kromatv/i18n';
import { type ReactNode, useEffect } from 'react';
import { I18nManager } from 'react-native';
import { DirectionContext } from './direction';

export interface DirectionRootProps {
  locale: string;
  children: ReactNode;
}

/** Tells the tree which way its layout runs. React Native lays out by
 *  `I18nManager`, which takes a new direction only when the app next starts:
 *  the tree is told the way this launch runs, and the next launch is set to
 *  run the way `locale` is written. */
export function DirectionRoot({ locale, children }: Readonly<DirectionRootProps>) {
  useEffect(() => {
    const rightToLeft = directionOf(locale) === 'rtl';
    I18nManager.allowRTL(rightToLeft);
    I18nManager.forceRTL(rightToLeft);
  }, [locale]);
  const dir = I18nManager.getConstants().isRTL ? 'rtl' : 'ltr';
  return <DirectionContext value={dir}>{children}</DirectionContext>;
}
