// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickFile } from '#web/shared/lib/device/pick-file';

const PHOTO = new File(['png'], 'poster.png', { type: 'image/png' });

function chooser(answer: (input: HTMLInputElement) => void) {
  const input = document.createElement('input');
  vi.spyOn(document, 'createElement').mockReturnValue(input);
  vi.spyOn(input, 'click').mockImplementation(() => answer(input));
  return input;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a file from the file chooser', () => {
  it('is the file chosen, from a chooser that offers what was asked', async () => {
    const input = chooser((opened) => {
      Object.defineProperty(opened, 'files', { value: [PHOTO] });
      opened.dispatchEvent(new Event('change'));
    });

    await expect(pickFile('image/*')).resolves.toBe(PHOTO);
    expect(input.accept).toBe('image/*');
  });

  it('is nothing when the chooser is closed', async () => {
    chooser((opened) => opened.dispatchEvent(new Event('cancel')));

    await expect(pickFile('.zip')).resolves.toBeNull();
  });

  it('is nothing when the chooser comes back empty', async () => {
    chooser((opened) => opened.dispatchEvent(new Event('change')));

    await expect(pickFile('.zip')).resolves.toBeNull();
  });
});
