import { describe, expect, it } from 'vitest';
import { boughtLetter, lostKeyLetter, written } from './letter';

const HREF = 'https://kroma.tv/plus/recover#abc';

describe('a letter', () => {
  it('says the same with its styles and without', async () => {
    const { subject, text, html } = await written(
      lostKeyLetter('en', [{ href: HREF, monthlyBytes: 1024 ** 4 }]),
    );

    expect(subject).toBe('A new key for your KROMA+ licence');
    expect(text.split('\n\n')).toEqual([
      expect.stringMatching(/^Here is the link/),
      `Make a new key: ${HREF}`,
      expect.stringMatching(/^The link works once/),
      'A question? Reply to this email.',
    ]);
    expect(html).toContain(`href="${HREF}"`);
    expect(html).toMatch(/^<!doctype html>\s*<html lang="en" dir="ltr">/);
    expect(html).not.toContain('a month');
  });

  it('names each licence when it is about several', async () => {
    const licences = [
      { href: `${HREF}1`, monthlyBytes: 2.5 * 1024 ** 4 },
      { href: `${HREF}2`, monthlyBytes: null },
    ];

    const { text, html } = await written(lostKeyLetter('fr', licences));

    expect(text).toContain(`2,5\u202fTo par mois\nCréer une nouvelle clé: ${HREF}1`);
    expect(text).toContain(`\n\nCréer une nouvelle clé: ${HREF}2`);
    expect(html.match(/>2,5\u202fTo par mois<\/div>/g)).toHaveLength(1);
  });

  it('is laid out from right to left in Arabic', async () => {
    const { html } = await written(boughtLetter('ar', HREF));

    expect(html).toContain('<html lang="ar" dir="rtl">');
  });

  it('takes a buyer back to their licence', async () => {
    const { subject, text } = await written(boughtLetter('en', 'https://kroma.tv/plus/thanks'));

    expect(subject).toBe('Your KROMA+ licence');
    expect(text).toContain('Activate KROMA+: https://kroma.tv/plus/thanks');
    expect(text).toContain('Keep this email.');
  });
});
