import { type ModuleTranslate, useT } from '@kromatv/module-sdk';
import { CONTROL, type IconName, Menu, Row } from '@kromatv/ui/kit';
import { useNavigate } from '@tanstack/react-router';
import { Linking } from 'react-native';
import type { DownloadState } from './download-state';
import { joinsSwarm } from './protocol';
import type { DownloadView } from './schemas';

/** What a row's menu can do to its download. */
export interface DownloadHandlers {
  onPause: () => void;
  onResume: () => void;
  onRetry: () => void;
  onAskPeers: () => void;
  onRelink: () => void;
  onContents: () => void;
  onRemove: () => void;
}

interface DownloadActionsMenuProps {
  dl: DownloadView;
  state: DownloadState;
  busy: boolean;
  handlers: DownloadHandlers;
}

interface MenuAction {
  icon: IconName;
  label: string;
  onSelect: () => void;
  guarded: boolean;
}

function useOpenInKroma(dl: DownloadView): (() => void) | null {
  const navigate = useNavigate();
  const localId = dl.localId;
  if (!localId) {
    return null;
  }
  return () => {
    void navigate({
      to: dl.kind === 'movie' ? '/movies/$id' : '/shows/$id',
      params: { id: localId },
    });
  };
}

function openTrackerPage(url: string | null | undefined): (() => void) | null {
  if (!url) {
    return null;
  }
  return () => {
    void Linking.openURL(url);
  };
}

function action(icon: IconName, label: string, onSelect: () => void): MenuAction {
  return { icon, label, onSelect, guarded: true };
}

function link(icon: IconName, label: string, onSelect: (() => void) | null): MenuAction[] {
  return onSelect ? [{ icon, label, onSelect, guarded: false }] : [];
}

function swarmActions(
  { dl, state, handlers }: Readonly<DownloadActionsMenuProps>,
  t: ModuleTranslate,
): MenuAction[] {
  const { status, active } = state;
  const canAskPeers = joinsSwarm(dl) && (active || status === 'seeding');
  return [
    ...(active ? [action('player-pause', t('downloads.pause'), handlers.onPause)] : []),
    ...(status === 'paused'
      ? [action('player-play', t('downloads.resume'), handlers.onResume)]
      : []),
    ...(canAskPeers ? [action('users-plus', t('downloads.askPeers'), handlers.onAskPeers)] : []),
  ];
}

function useMenuActions(props: Readonly<DownloadActionsMenuProps>): MenuAction[] {
  const t = useT();
  const { handlers } = props;
  return [
    ...swarmActions(props, t),
    action('refresh', t('downloads.retry'), handlers.onRetry),
    action('link', t('downloads.relink'), handlers.onRelink),
    ...link('list', t('contents.title'), handlers.onContents),
    ...link('info-circle', t('downloads.openInKroma'), useOpenInKroma(props.dl)),
    ...link('external-link', t('downloads.viewOnTracker'), openTrackerPage(props.dl.detailsUrl)),
  ];
}

/** The "..." menu at the end of a download's row, in the table and in the list. */
export function DownloadActionsMenu(props: Readonly<DownloadActionsMenuProps>) {
  const t = useT();
  const actions = useMenuActions(props);
  return (
    <Row justify="flex-end">
      <Menu.Root label={t('downloads.rowActions')} align="end">
        <Menu.Trigger diameter={CONTROL.sm.height} />
        {actions.map((one) => (
          <Menu.Item
            key={one.icon}
            icon={one.icon}
            label={one.label}
            onSelect={one.onSelect}
            disabled={one.guarded && props.busy}
          />
        ))}
        <Menu.Separator />
        <Menu.Item
          icon="trash"
          label={t('downloads.remove')}
          onSelect={props.handlers.onRemove}
          disabled={props.busy}
          tone="danger"
        />
      </Menu.Root>
    </Row>
  );
}
