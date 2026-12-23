// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { onScreen } from '#ui/testing';
import { GenerateWizard } from './generate-wizard.component';

afterEach(cleanup);

const BOTH = { transcribe: true, translate: true };

const sub = (index: number, over: Partial<PlayerSub> = {}): PlayerSub => ({
  index,
  language: 'eng',
  codec: 'subrip',
  url: `/sub/${index}.vtt`,
  selectable: true,
  ...over,
});

const SOURCES = [sub(3, { label: 'English SDH' }), sub(5, { language: 'fra' })];

type WizardProps = ComponentProps<typeof GenerateWizard>;

function wizard(over: Partial<WizardProps> = {}) {
  const props: WizardProps = {
    caps: BOTH,
    sources: SOURCES,
    onStart: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  const view = render(onScreen(<GenerateWizard {...props} />, { remote: true }));
  const show = (next: Partial<WizardProps>) =>
    view.rerender(onScreen(<GenerateWizard {...props} {...next} />, { remote: true }));
  return { ...props, show };
}

function press(...keys: string[]) {
  for (const key of keys) {
    act(() => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
    });
  }
}

const click = (name: string) => fireEvent.click(screen.getByLabelText(name));
const chosen = (name: string) => screen.getByLabelText(name).getAttribute('aria-selected');
const focused = () => document.activeElement?.getAttribute('aria-label');

describe('GenerateWizard', () => {
  it('asks for a transcription in the first language at the balanced quality', () => {
    const { onStart, onClose } = wizard();

    click('Start generation');

    expect(onStart).toHaveBeenCalledWith({ mode: 'transcribe', lang: 'fr', quality: 'balanced' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('starts on the translation where the server cannot transcribe', () => {
    const { onStart } = wizard({ caps: { transcribe: false, translate: true } });
    expect(chosen('Translate')).toBe('true');

    click('Start generation');

    expect(onStart).toHaveBeenCalledWith({ mode: 'translate', sourceIndex: 3 });
  });

  it('takes the mode that is pressed', () => {
    wizard();

    click('Translate');
    expect(chosen('Translate')).toBe('true');

    click('Transcribe');
    expect(chosen('Transcribe')).toBe('true');
    expect(chosen('Translate')).toBe('false');
  });

  it.each([
    ['Translate', { transcribe: true, translate: false }, 'Transcribe'],
    ['Transcribe', { transcribe: false, translate: true }, 'Translate'],
  ])('refuses %s where the server does not offer it', (name, caps, kept) => {
    wizard({ caps });

    click(name);

    expect(screen.getByLabelText(name).getAttribute('aria-disabled')).toBe('true');
    expect(chosen(kept)).toBe('true');
  });

  it('offers no mode before the server said what it can do', () => {
    wizard({ caps: null });

    expect(screen.getByLabelText('Transcribe').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByLabelText('Translate').getAttribute('aria-disabled')).toBe('true');
  });

  it('goes round the languages both ways', () => {
    const { onStart } = wizard();

    click('Increase Spoken language to transcribe');
    expect(screen.getByText('English')).toBeTruthy();

    click('Decrease Spoken language to transcribe');
    click('Decrease Spoken language to transcribe');
    expect(screen.getByText('Arabic')).toBeTruthy();

    click('Start generation');
    expect(onStart).toHaveBeenCalledWith({ mode: 'transcribe', lang: 'ar', quality: 'balanced' });
  });

  it('goes round the qualities both ways', () => {
    const { onStart } = wizard();

    click('Increase Model quality');
    expect(screen.getByText('Accurate')).toBeTruthy();

    click('Increase Model quality');
    expect(screen.getByText('Fast')).toBeTruthy();

    click('Decrease Model quality');
    click('Start generation');
    expect(onStart).toHaveBeenCalledWith({ mode: 'transcribe', lang: 'fr', quality: 'accurate' });
  });

  it('goes round the subtitles it can translate, by their own index', () => {
    const { onStart } = wizard();
    click('Translate');
    expect(screen.getByText('English SDH')).toBeTruthy();

    click('Increase Source subtitle');
    expect(screen.getByText('FRA')).toBeTruthy();

    click('Increase Source subtitle');
    click('Decrease Source subtitle');
    click('Start generation');
    expect(onStart).toHaveBeenCalledWith({ mode: 'translate', sourceIndex: 5 });
  });

  it('numbers a source that has neither a name nor a language', () => {
    wizard({ sources: [sub(4, { language: null })] });

    click('Translate');

    expect(screen.getByText('Track 5')).toBeTruthy();
  });

  it('says there is nothing to translate, and starts nothing', () => {
    const { onStart, onClose } = wizard({ sources: [] });
    click('Translate');
    expect(screen.getByText('No text subtitle to translate')).toBeTruthy();

    click('Start generation');

    expect(onStart).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the first source on screen when the one chosen goes away', () => {
    const { show } = wizard();
    click('Translate');
    click('Increase Source subtitle');

    show({ sources: SOURCES.slice(0, 1) });

    expect(screen.getByText('English SDH')).toBeTruthy();
  });

  it('closes on its own button', () => {
    const { onClose, onStart } = wizard();

    click('Close generation');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });
});

describe('GenerateWizard under a remote', () => {
  it('opens on the modes and turns between them on left and right', () => {
    wizard();
    expect(focused()).toBe('Generate a subtitle');

    press('ArrowRight');
    expect(chosen('Translate')).toBe('true');

    press('ArrowLeft');
    expect(chosen('Transcribe')).toBe('true');
  });

  it('stays on the one mode the server offers', () => {
    wizard({ caps: { transcribe: true, translate: false } });

    press('ArrowRight');

    expect(chosen('Transcribe')).toBe('true');
  });

  it('walks down from the modes to the start, changing each field on the way', () => {
    const { onStart } = wizard();

    press('ArrowDown', 'ArrowRight');
    expect(focused()).toBe('Spoken language to transcribe: English');

    press('ArrowDown', 'ArrowLeft');
    expect(focused()).toBe('Model quality: Fast');

    press('ArrowDown');
    expect(focused()).toBe('Start generation');

    press('Enter');
    expect(onStart).toHaveBeenCalledWith({ mode: 'transcribe', lang: 'en', quality: 'fast' });
  });
});
