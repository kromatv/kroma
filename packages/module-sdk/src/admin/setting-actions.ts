import type { KromaClient } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';
import type { useT } from '@kromatv/ui';

// For the core's own actions: a module's page draws its own buttons.
type T = ReturnType<typeof useT>;
export interface ActionSpec {
  label: MessageKey;
  running: MessageKey;
  failed: MessageKey;
  run: (client: KromaClient) => Promise<{ sentTo: string; asked?: boolean }>;
  ok: (t: T, r: { sentTo: string; asked?: boolean }) => string;
}
export const ACTIONS: Record<string, ActionSpec> = {
  smtpTest: {
    label: 'admin.smtpTestRun',
    running: 'admin.smtpTestSending',
    failed: 'admin.smtpTestFailed',
    run: (client) => client.admin.testSmtp(),
    ok: (t, r) => t('admin.smtpTestOk', { email: r.sentTo }),
  },
  relayTest: {
    label: 'admin.relayTestRun',
    running: 'admin.relayTestSending',
    failed: 'admin.relayTestFailed',
    run: (client) => client.admin.testRelay(),
    ok: (t, r) =>
      r.asked
        ? t('admin.relayTestAsked', { email: r.sentTo })
        : t('admin.relayTestOk', { email: r.sentTo }),
  },
};
