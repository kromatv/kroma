import type { MessageKey } from '@kromatv/i18n';
import { Denied, SettingsView, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, PageHeader, styles } from '@kromatv/ui/kit';
import { type ReactElement, useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { TabBar } from '#admin/shared/console/choice-bar.component';
import { NetworkConnections } from '#admin/features/network/network-connections.component';
import { NetworkDestinations } from '#admin/shared/network/network-destinations.component';
import { NetworkInbound } from '#admin/features/network/network-inbound.component';
import { NetworkListeners } from '#admin/features/network/network-listeners.component';
import { NetworkMiddleware } from '#admin/features/network/network-middleware.component';
import { RuleEditor } from '#admin/features/network/network-rule-editor.component';
import { NETWORK_TABS, type NetworkTab } from '#admin/features/network/network-tabs';
import {
  type DangerWords,
  useDangerQuestion,
} from '#admin/shared/dialogs/use-danger-question.hook';

const LABEL: Record<NetworkTab, MessageKey> = {
  connections: 'network.tabConnections',
  destinations: 'network.tabDestinations',
  inbound: 'network.tabInbound',
  rules: 'network.tabRules',
  middleware: 'network.tabMiddleware',
  listeners: 'network.tabListeners',
  settings: 'network.tabSettings',
};

type TabBody = (onRulesDirty: (dirty: boolean) => void) => ReactElement;

const BODY: Record<NetworkTab, TabBody> = {
  connections: () => <NetworkConnections />,
  destinations: () => <NetworkDestinations />,
  inbound: () => <NetworkInbound />,
  rules: (onRulesDirty) => <RuleEditor onDirtyChange={onRulesDirty} />,
  middleware: () => <NetworkMiddleware />,
  listeners: () => <NetworkListeners />,
  settings: () => (
    <SettingsView
      view="network"
      titleKey="admin.pageNetwork"
      subtitleKey="admin.pageNetworkSub"
      embedded
    />
  ),
};

interface NetworkBodyProps {
  tab: NetworkTab;
  onTab: (tab: NetworkTab) => void;
}

const LEAVE_WORDS: DangerWords = {
  title: 'network.leaveTitle',
  message: 'network.leaveMessage',
  confirm: 'network.discard',
  cancel: 'network.stay',
};

const s = styles({
  tabs: { mt: 20, mb: 12, align: 'stretch', '@md': { mb: 20, align: 'flex-start' } },
});

function NetworkBody({ tab, onTab }: Readonly<NetworkBodyProps>) {
  const t = useT();
  const ask = useDangerQuestion(LEAVE_WORDS);
  const { LeaveGuard } = useAdminPlatform();
  const [rulesDirty, setRulesDirty] = useState(false);
  const unsaved = tab === 'rules' && rulesDirty;

  const pick = async (next: NetworkTab) => {
    if (next === tab || (unsaved && !(await ask()))) {
      return;
    }
    setRulesDirty(false);
    onTab(next);
  };

  return (
    <>
      <LeaveGuard unsaved={unsaved} ask={ask} />
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.pageNetwork')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('network.pageSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <Box style={s.tabs}>
        <TabBar
          label={t('admin.pageNetwork')}
          value={tab}
          options={NETWORK_TABS}
          labels={LABEL}
          onChange={(next) => void pick(next)}
        />
      </Box>
      {BODY[tab](setRulesDirty)}
    </>
  );
}

interface NetworkScreenProps {
  tab?: NetworkTab;
  onTab?: (tab: NetworkTab) => void;
}

/** The server's network: the connections it makes and takes, the rules that
 *  allow or refuse them, the middleware and listeners modules add, and the
 *  network settings. The tab lives in the shell when it passes `tab` (the
 *  web's `?tab=`), else in the page, starting on the connections. */
export function NetworkScreen({ tab, onTab }: Readonly<NetworkScreenProps>) {
  const [own, setOwn] = useState<NetworkTab>('connections');
  const allowed = useCap('settings.manage');
  const go = (next: NetworkTab) => {
    setOwn(next);
    onTab?.(next);
  };
  return allowed ? <NetworkBody tab={tab ?? own} onTab={go} /> : <Denied />;
}
