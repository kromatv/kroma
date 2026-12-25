// @vitest-environment jsdom

import { createStyleTestHost, declared, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { type ClientTestState, DownloadClientCard } from './download-client-card.component';
import { aClient } from './download-client.fixture';
import { mount } from './module-stage.fixture';
import type { DownloadClientView } from './schemas';

const styleHost = createStyleTestHost();

const ENGINE = aClient();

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

const inkOf = (startingForMs: number, line: string) => {
  card(aClient({ state: 'starting', startingForMs }));
  return declared(screen.getByText(line), 'color');
};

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

  it.each(['ready', 'starting', 'stopped'] as const)('says its engine is %s', (state) => {
    card(aClient({ state }));

    expect(screen.getByText(`dlclients.state.${state}`)).toBeTruthy();
    expect(screen.queryAllByRole('progressbar')).toHaveLength(state === 'starting' ? 1 : 0);
  });

  it('sets a start that takes too long in the accent colour', () => {
    expect(inkOf(45_000, 'dlclients.state.startingSlow')).not.toBe(
      inkOf(44_999, 'dlclients.state.starting'),
    );
  });

  it.each([
    [44_999, 'dlclients.state.starting'],
    [45_000, 'dlclients.state.startingSlow {"minutes":"1"}'],
    [119_999, 'dlclients.state.startingSlow {"minutes":"1"}'],
    [150_000, 'dlclients.state.startingSlow {"minutes":"2"}'],
  ])('counts the minutes of an engine %i ms into a start', (startingForMs, line) => {
    mount(
      <DownloadClientCard
        client={aClient({ state: 'starting', startingForMs })}
        onToggle={() => undefined}
        onTest={() => undefined}
      />,
    );

    expect(screen.getByText(line)).toBeTruthy();
  });

  it('counts no minutes once the engine is up', () => {
    card(aClient({ state: 'ready', startingForMs: 150_000 }));

    expect(screen.getByText('dlclients.state.ready')).toBeTruthy();
  });

  it('says nothing went wrong when a test gave neither a version nor a reason', () => {
    card(ENGINE, { test: { result: { ok: false } } });

    expect(screen.getByText('dlclients.notTested')).toBeTruthy();
  });
});
