// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormatEditor } from './format-editor.component';
import { customFormat } from './rules.fixtures';
import type { Condition, CustomFormat } from './rules-schemas';
import { fieldOf, fill, isHeld, onStage, pick, press, pressButton } from './stage.fixture';

const SAVE = 'PUT /acquisition/formats/vff';

const REMOVE_NAME = 'acq.conditionRemoveOf {"name":"acq.condition.releaseTitle"}';
const REMOVE_YEAR = 'acq.conditionRemoveOf {"name":"acq.condition.year"}';
const REMOVE_SOURCE = 'acq.conditionRemoveOf {"name":"acq.condition.source"}';

const NAME: Condition = { type: 'releaseTitle', pattern: 'VFF', negate: false, required: false };
const YEAR: Condition = { type: 'year', min: 2010, max: null, negate: false, required: false };
const SOURCE: Condition = { type: 'source', value: 'WebDl', negate: false, required: false };

function openEditor(over: Partial<CustomFormat> = {}, answers: Answers = { [SAVE]: { ok: true } }) {
  const onClose = vi.fn();
  const onSaved = vi.fn(() => Promise.resolve());
  const stage = onStage(
    <FormatEditor
      format={customFormat(over)}
      taken={['vff']}
      onClose={onClose}
      onSaved={onSaved}
    />,
    answers,
  );
  return { ...stage, onClose, onSaved };
}

const button = (name: string) => screen.getByRole('button', { name });

const onFocus = (name: string) => waitFor(() => expect(document.activeElement).toBe(button(name)));

describe('the editor of a custom format', () => {
  it('sums up what the format matches', () => {
    openEditor({ conditions: [NAME] });
    expect(screen.getByText(/acq\.condition\.releaseTitle = VFF/)).toBeTruthy();

    fill('acq.conditionPattern', 'VFQ');

    expect(screen.getByText(/acq\.condition\.releaseTitle = VFQ/)).toBeTruthy();
  });

  it('saves the name and the conditions, then says so and closes', async () => {
    const { requests, onSaved, onClose } = openEditor({ conditions: [NAME, YEAR] });
    fill('acq.formatName', ' True French ');
    fill('acq.conditionPattern', 'TRUEFRENCH');

    pressButton('common.save');

    expect(await screen.findByText('acq.formatSaved {"name":"True French"}')).toBeTruthy();
    expect(requests).toEqual([
      {
        route: SAVE,
        body: {
          id: 'vff',
          name: 'True French',
          conditions: [{ ...NAME, pattern: 'TRUEFRENCH' }, YEAR],
        },
      },
    ]);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gives a new format an id no other one holds', async () => {
    const { requests, onClose } = openEditor(
      { id: '' },
      { 'PUT /acquisition/formats/vff-2': { ok: true } },
    );
    expect(screen.getByRole('heading', { name: 'acq.formatNew' })).toBeTruthy();

    pressButton('common.save');

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(requests.map((sent) => sent.route)).toEqual(['PUT /acquisition/formats/vff-2']);
  });

  it('refuses a name left blank', () => {
    openEditor();
    expect(isHeld('common.save')).toBe(false);

    fill('acq.formatName', '  ');

    expect(isHeld('common.save')).toBe(true);
  });

  it('refuses a format without a condition', () => {
    openEditor({ conditions: [NAME] });

    pressButton(REMOVE_NAME);

    expect(isHeld('common.save')).toBe(true);
  });

  it('stays open on what was typed and says why the save was refused', async () => {
    const { onClose, onSaved } = openEditor(
      {},
      { [SAVE]: new Error('the pattern is not a regex') },
    );
    fill('acq.conditionPattern', '(');

    pressButton('common.save');

    expect(await screen.findByText('the pattern is not a regex')).toBeTruthy();
    expect(fieldOf('acq.conditionPattern').value).toBe('(');
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('sends nothing on cancel', () => {
    const { requests, onClose } = openEditor();

    pressButton('common.cancel');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(requests).toEqual([]);
  });
});

describe('the conditions of a custom format', () => {
  it('gain a blank one at the end', async () => {
    const { requests, onClose } = openEditor({ conditions: [YEAR] });

    pressButton('acq.conditionAdd');
    pressButton('common.save');

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(requests[0]?.body).toMatchObject({ conditions: [YEAR, { ...NAME, pattern: '' }] });
  });

  it('bring the button that adds them back into view', async () => {
    const scrollIntoView = vi.fn();
    openEditor();
    Reflect.set(button('acq.conditionAdd'), 'scrollIntoView', scrollIntoView);

    pressButton('acq.conditionAdd');

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }));
  });

  it('keep what was typed in the others when one goes', () => {
    openEditor({ conditions: [YEAR, NAME] });
    fill('acq.conditionPattern', 'VFQ');

    pressButton(REMOVE_YEAR);

    expect(screen.queryByLabelText('acq.conditionMinYear')).toBeNull();
    expect(fieldOf('acq.conditionPattern').value).toBe('VFQ');
  });

  it('hand the focus to the one below when one goes', async () => {
    openEditor({ conditions: [YEAR, NAME, SOURCE] });

    press(button(REMOVE_NAME));

    await onFocus(REMOVE_SOURCE);
  });

  it('hand the focus to the one above when the last goes', async () => {
    openEditor({ conditions: [YEAR, NAME] });

    press(button(REMOVE_NAME));

    await onFocus(REMOVE_YEAR);
  });

  it('hand the focus to the button that adds one when none is left', async () => {
    openEditor({ conditions: [NAME] });

    press(button(REMOVE_NAME));

    await onFocus('acq.conditionAdd');
  });

  it('change criterion in place', () => {
    openEditor({ conditions: [NAME] });

    pick('acq.conditionType', 'acq.condition.year');

    expect(fieldOf('acq.conditionMinYear').value).toBe('');
    expect(screen.queryByLabelText('acq.conditionPattern')).toBeNull();
  });
});
