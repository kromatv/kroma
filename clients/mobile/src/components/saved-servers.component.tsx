import { Button, ConfirmDialog, IconWell, ListRow, Menu } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { ServerRow, ServerSection } from './server-rows.component';
import { SwipedActions } from './swiped-actions.component';
import { SwipeRow } from './swipe-row.component';

/** A server the phone remembers, as the list of servers shows it. */
export type SavedServerRow = { url: string; name: string; host: string; offline: boolean };

function useNote({ name, host, offline }: SavedServerRow): string {
  const t = useT();
  const state = offline ? t('profiles.serverOffline') : null;
  const address = name === host ? null : host;
  return [state, address].filter(Boolean).join(' · ');
}

const glyphOf = ({ offline }: SavedServerRow) => (offline ? 'server-off' : 'server-2');

function Recalled({ server }: Readonly<{ server: SavedServerRow }>) {
  const note = useNote(server);
  return (
    <ListRow.Line>
      <ListRow.Leading>
        <IconWell name={glyphOf(server)} size="sm" />
      </ListRow.Leading>
      <ListRow.Label>{server.name}</ListRow.Label>
      {note ? <ListRow.Hint>{note}</ListRow.Hint> : null}
    </ListRow.Line>
  );
}

interface SavedServerProps {
  server: SavedServerRow;
  busy: string | null;
  onPress(): void;
  onRemove(): void;
}

function SavedServer({ server, busy, onPress, onRemove }: Readonly<SavedServerProps>) {
  const t = useT();
  const note = useNote(server);
  const remove = t('common.remove');
  const swiped = [{ key: 'delete', icon: 'trash', label: remove, onSelect: onRemove } as const];
  return (
    <SwipeRow renderActions={(close) => <SwipedActions entries={swiped} close={close} />}>
      <Menu.Root label={server.name}>
        <Menu.Region asChild>
          <ServerRow
            icon={glyphOf(server)}
            name={server.name}
            note={note}
            disabled={busy !== null}
            asked={busy === server.url}
            onPress={onPress}
          />
        </Menu.Region>
        <Menu.Header>
          <Recalled server={server} />
        </Menu.Header>
        <Menu.Item icon="trash" tone="danger" onSelect={onRemove}>
          {remove}
        </Menu.Item>
      </Menu.Root>
    </SwipeRow>
  );
}

function RemovableServer({
  server,
  onPress,
}: Readonly<{ server: SavedServerRow; onPress(): void }>) {
  const t = useT();
  const { name, host } = server;
  return (
    <ListRow.Root label={t('connect.removeServer', { name })} chevron={false} onPress={onPress}>
      <ListRow.Leading>
        <IconWell name="trash" size="sm" tone="danger" />
      </ListRow.Leading>
      <ListRow.Label>{name}</ListRow.Label>
      {name === host ? null : <ListRow.Hint>{host}</ListRow.Hint>}
    </ListRow.Root>
  );
}

function RemoveDialog({
  server,
  onClose,
  onConfirm,
}: Readonly<{ server: SavedServerRow; onClose(): void; onConfirm(): void }>) {
  const t = useT();
  return (
    <ConfirmDialog
      open
      width="sm"
      destructive
      title={t('connect.removeServerTitle', { name: server.name })}
      description={t('connect.removeServerSub')}
      confirmLabel={t('common.remove')}
      cancelLabel={t('common.cancel')}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}

export interface SavedServersProps {
  saved: readonly SavedServerRow[];
  /** The address of the server being asked. */
  busy: string | null;
  onPick(server: SavedServerRow): void;
  onRemove(url: string): void;
}

interface EditableServersProps extends Omit<SavedServersProps, 'onRemove'> {
  onLeave(server: SavedServerRow): void;
}

function EditableServers({ saved, busy, onPick, onLeave }: Readonly<EditableServersProps>) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const edit = (
    <Button
      size="sm"
      variant="glass"
      label={editing ? t('common.done') : t('common.edit')}
      onPress={() => setEditing(!editing)}
    />
  );
  return (
    <ServerSection title={t('connect.yourServers')} action={edit}>
      {saved.map((server) => {
        const leave = () => onLeave(server);
        return editing ? (
          <RemovableServer key={server.url} server={server} onPress={leave} />
        ) : (
          <SavedServer
            key={server.url}
            server={server}
            busy={busy}
            onPress={() => onPick(server)}
            onRemove={leave}
          />
        );
      })}
    </ServerSection>
  );
}

/** The servers the phone remembers. One is removed from the list's own edit
 *  button, by a swipe or by a long press, and always asked about first. */
export function SavedServers({ onRemove, ...list }: Readonly<SavedServersProps>) {
  const [leaving, setLeaving] = useState<SavedServerRow | null>(null);
  const confirm = (url: string) => {
    setLeaving(null);
    onRemove(url);
  };
  return (
    <>
      <EditableServers {...list} onLeave={setLeaving} />
      {leaving ? (
        <RemoveDialog
          server={leaving}
          onClose={() => setLeaving(null)}
          onConfirm={() => confirm(leaving.url)}
        />
      ) : null}
    </>
  );
}
