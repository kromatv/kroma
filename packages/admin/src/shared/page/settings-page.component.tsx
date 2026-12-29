import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import type { ReactNode } from 'react';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { CapGate } from '#admin/shared/page/cap-gate.component';

interface SettingsPageProps {
  title: MessageKey;
  subtitle: MessageKey;
  children: ReactNode;
}

/** A page of the console that only an account who may change the server's
 *  settings opens: its title, then `children`. */
export function SettingsPage({ title, subtitle, children }: Readonly<SettingsPageProps>) {
  const t = useT();
  return (
    <CapGate cap="settings.manage">
      <ConsoleHeader title={t(title)} subtitle={t(subtitle)} />
      {children}
    </CapGate>
  );
}
