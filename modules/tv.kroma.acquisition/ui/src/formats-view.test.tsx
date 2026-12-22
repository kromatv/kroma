// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { blankCondition } from './condition-draft';
import { FormatsView } from './formats-view.component';
import { customFormat, rules } from './rules.fixtures';
import type { CustomFormat } from './rules-schemas';
import { fill, onStage, press, pressButton } from './stage.fixture';

function openFormats(formats: CustomFormat[], answers: Answers = {}) {
  const onSaved = vi.fn(() => Promise.resolve());
  const stage = onStage(<FormatsView rules={rules({ formats })} onSaved={onSaved} />, answers);
  return { ...stage, onSaved };
}

function choose(action: string) {
  pressButton('acq.formatActionsOf {"name":"VFF"}');
  press(screen.getByRole('menuitem', { name: action }));
}

const nameField = () => screen.getByLabelText('acq.formatName');

describe('the list of custom formats', () => {
  it('says there is none yet', () => {
    openFormats([]);

    expect(screen.getByText('acq.formatsEmpty')).toBeTruthy();
    expect(screen.getByText('acq.formatsEmptyHint')).toBeTruthy();
  });

  it('sums each format up in its first four conditions', () => {
    const conditions = (['hdr', 'size', 'year', 'source', 'audio', 'edition'] as const).map(
      blankCondition,
    );

    openFormats([customFormat({ conditions })]);

    expect(screen.getByText('VFF')).toBeTruthy();
    expect(screen.getByText('acq.conditionMore {"count":2}')).toBeTruthy();
  });

  it('counts nothing more for a format of four conditions', () => {
    const conditions = (['hdr', 'size', 'year', 'source'] as const).map(blankCondition);

    openFormats([customFormat({ conditions })]);

    expect(screen.queryByText(/acq\.conditionMore/)).toBeNull();
  });
});

describe('writing a custom format', () => {
  it('starts a new one from a single blank condition', () => {
    openFormats([]);

    pressButton('acq.formatNew');

    expect(screen.getByRole('heading', { name: 'acq.formatNew' })).toBeTruthy();
    expect(nameField()).toHaveProperty('value', '');
    expect(screen.getByLabelText('acq.conditionPattern')).toHaveProperty('value', '');
  });

  it('opens a format from its menu', () => {
    openFormats([customFormat()]);

    choose('acq.formatEdit');

    expect(screen.getByRole('heading', { name: 'acq.formatEdit' })).toBeTruthy();
    expect(nameField()).toHaveProperty('value', 'VFF');
  });

  it('opens a format whose row is pressed', () => {
    openFormats([customFormat()]);

    press(screen.getByText('VFF'));

    expect(nameField()).toHaveProperty('value', 'VFF');
  });

  it('saves a copy under an id of its own', async () => {
    const { requests, onSaved } = openFormats([customFormat()], {
      'PUT /acquisition/formats/vf2': { ok: true },
    });
    choose('acq.formatDuplicate');
    fill('acq.formatName', 'VF2');

    pressButton('common.save');

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests).toEqual([
      {
        route: 'PUT /acquisition/formats/vf2',
        body: { ...customFormat(), id: 'vf2', name: 'VF2' },
      },
    ]);
  });

  it('closes on cancel and saves nothing', () => {
    const { requests } = openFormats([customFormat()]);
    choose('acq.formatDuplicate');

    pressButton('common.cancel');

    expect(screen.queryByLabelText('acq.formatName')).toBeNull();
    expect(requests).toEqual([]);
  });
});

describe('deleting a custom format', () => {
  const DELETE = 'DELETE /acquisition/formats/vff';

  it('asks first, then deletes it and reads the rules again', async () => {
    const { requests, onSaved } = openFormats([customFormat()], { [DELETE]: { ok: true } });
    choose('common.delete');
    await screen.findByText('acq.formatDeleteTitle {"name":"VFF"}');

    pressButton('common.delete');

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests.map((sent) => sent.route)).toEqual([DELETE]);
  });

  it('leaves it alone when the answer is no', async () => {
    const { requests } = openFormats([customFormat()], { [DELETE]: { ok: true } });
    choose('common.delete');
    await screen.findByText('acq.formatDeleteTitle {"name":"VFF"}');

    pressButton('common.cancel');

    await waitFor(() =>
      expect(screen.queryByText('acq.formatDeleteTitle {"name":"VFF"}')).toBeNull(),
    );
    expect(requests).toEqual([]);
  });

  it('says why it could not', async () => {
    const { onSaved } = openFormats([customFormat()], { [DELETE]: new Error('still in use') });
    choose('common.delete');
    await screen.findByText('acq.formatDeleteTitle {"name":"VFF"}');

    pressButton('common.delete');

    expect(await screen.findByText('still in use')).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
