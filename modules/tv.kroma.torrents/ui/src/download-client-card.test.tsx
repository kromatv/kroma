// @vitest-environment jsdom

import { createStyleTestHost, declared, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { type ClientTestState, DownloadClientCard } from './download-client-card.component';
import { DownloadClientId, type DownloadClientView } from './schemas';

const styleHost = createStyleTestHost();

const ENGINE: DownloadClientView = {
  id: DownloadClientId.parse('embedded'),
  kind: 'embedded',
  name: 'Moteur intégré du serveur',
  url: '',
  username: '',
  hasPassword: false,
  configuredSettings: [],
  protocols: ['torrent'],
  enabled: true,
  priority: 0,
  createdAt: 1,
  builtin: true,
  state: 'ready',
  startingForMs: null,
};

function card(
  client: DownloadClientView,
  extra: Readonly<{ onEdit?: () => void; test?: ClientTestState }> = {},
) {
  const toggled: boolean[] = [];
  styleHost.render(
    onScreen(
      <DownloadClientCard
        client={client}
        onToggle={(enabled) => toggled.push(enabled)}
        onTest={() => undefined}
        onEdit={extra.onEdit}
        test={extra.test}
      />,
    ),
  );
  return toggled;
}

afterEach(() => {
  cleanup();
});

describe('a download client card', () => {
  it('sets the kind and protocols under the name, so a long name has the width', () => {
    card(ENGINE);

    const name = screen.getByText('Moteur intégré du serveur');
    const column = name.parentElement;

    expect(column && declared(column, 'flex-direction')).not.toBe('row');
    expect(column?.textContent).toContain('dlclients.embedded');
  });

  it('names a client of another engine by its kind', () => {
    card({ ...ENGINE, builtin: false, kind: 'qbittorrent', url: 'http://nas:8080' });

    expect(screen.getByText('qbittorrent')).toBeTruthy();
    expect(screen.getByText('http://nas:8080')).toBeTruthy();
  });

  it('offers no edit for the built-in engine', () => {
    card(ENGINE);

    expect(screen.queryByLabelText('dlclients.edit')).toBeNull();
  });

  it('hands the switch to its caller', () => {
    const toggled = card(ENGINE, { onEdit: () => undefined });

    fireEvent.click(screen.getByRole('switch'));

    expect(toggled).toEqual([false]);
    expect(screen.getByLabelText('dlclients.edit')).toBeTruthy();
  });

  it('says a test is running while it runs', () => {
    card(ENGINE, { test: { busy: true } });

    expect(screen.getByText('dlclients.testing')).toBeTruthy();
  });

  it('shows why a test failed, from the request or from the engine', () => {
    card(ENGINE, { test: { error: 'connection refused' } });
    card(ENGINE, { test: { result: { ok: false, error: 'wrong password' } } });

    expect(screen.getByText('connection refused')).toBeTruthy();
    expect(screen.getByText('wrong password')).toBeTruthy();
  });

  it('shows the engine version once a test passed', () => {
    card(ENGINE, { test: { result: { ok: true, version: 'v5.0.4' } } });
    card(ENGINE, { test: { result: { ok: true } } });

    expect(screen.getByText('v5.0.4')).toBeTruthy();
    expect(screen.queryByText('dlclients.notTested')).toBeNull();
  });

  it('says a client whose engine state is unknown was never tested', () => {
    card({ ...ENGINE, state: 'unknown' });

    expect(screen.getByText('dlclients.notTested')).toBeTruthy();
  });
});
