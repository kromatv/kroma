// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { type KitConfig, KitProvider } from '#ui/configure';
import { I18nProvider } from '#ui/services/i18n';
import { writtenSize } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { AppearanceRow } from './appearance-row.component';
import { Choice, Meter } from './appearance-controls.component';
import { CycleField } from './cycle-field.component';
import { GenerationRow } from './generation-row.component';
import { MenuRow } from './menu-row.component';
import { ModeTabs } from './mode-tabs.component';
import { PickList } from './pick-list.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const noop = vi.fn();

const panel: ReactNode = (
  <>
    <MenuRow
      autoFocus={false}
      entry={{ id: 'speed', icon: null, label: 'Speed', value: 'Normal', activate: noop }}
    />
    <PickList
      current="en"
      options={[{ value: 'en', label: 'English', sub: 'Stereo' }]}
      hint="Applies to this title"
      onSelect={noop}
      onBack={noop}
    />
    <AppearanceRow label="Position" autoFocus={false} onStep={noop}>
      <Choice label="Bottom" />
      <Meter value={40} />
    </AppearanceRow>
    <CycleField label="Spoken language" value="French" onStep={noop} />
    <GenerationRow
      generation={{
        id: 'g1',
        subId: 's1',
        lang: 'Italian',
        mode: 'transcribe',
        status: 'error',
        stage: 'transcribe',
        progress: 0,
        etaSec: null,
        error: 'No speech found',
      }}
      onCancel={noop}
    />
    <ModeTabs mode="transcribe" caps={null} onPick={noop} onTurn={noop} />
  </>
);

const LINES = [
  ['Speed', 17, 26],
  ['Normal', 15, 24],
  ['English', 17, 26],
  ['Stereo', 15, 24],
  ['Applies to this title', 15, 24],
  ['Position', 15, 24],
  ['Bottom', 13, 23],
  ['40%', 15, 24],
  ['Spoken language', 17, 26],
  ['French', 17, 26],
  ['Italian', 17, 26],
  ['No speech found', 13, 23],
] as const;

const sizes = () => LINES.map(([words]) => [words, writtenSize(screen.getByText(words))]);

const show = (config: KitConfig) =>
  render(
    <KitProvider config={config}>
      <I18nProvider locale="en">{panel}</I18nProvider>
    </KitProvider>,
  );

it('types the settings for the hand and the desk away from a television', () => {
  show({});

  expect(sizes()).toEqual(LINES.map(([words, near]) => [words, near]));
});

it('types them for a sofa on a television', () => {
  show({ formFactor: 'tv', remote: true });

  expect(sizes()).toEqual(LINES.map(([words, , far]) => [words, far]));
});
