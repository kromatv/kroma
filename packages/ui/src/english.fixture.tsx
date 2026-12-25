import type { ReactNode } from 'react';
import { I18nProvider } from '#ui/services/i18n';

export function English({ children }: Readonly<{ children?: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}
