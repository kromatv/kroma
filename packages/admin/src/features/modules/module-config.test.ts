import type { ModuleConfigForm } from '@kromatv/client/modules';
import { describe, expect, it } from 'vitest';
import { draftOf, patchOf, shownFields } from '#admin/features/modules/module-config';

const FORM: ModuleConfigForm = {
  fields: [
    { key: 'limit', label: 'Notes per title', type: 'number', min: 1, max: 50 },
    { key: 'loud', label: 'Loud', type: 'bool' },
    { key: 'mode', label: 'Mode', type: 'select', options: ['fast', 'slow'] },
    { key: 'apiKey', label: 'API key', type: 'string', secret: true },
  ],
  values: { limit: 10 },
  secrets: { apiKey: true },
};

describe('draftOf', () => {
  it('starts each control from its value, a secret empty, and an unset one blank', () => {
    expect(draftOf(FORM)).toEqual({ limit: '10', loud: 'false', mode: '', apiKey: '' });
  });

  it('starts an unset number at its lower bound, or at zero', () => {
    const endless = { key: 'days', label: 'Days', type: 'number' } as const;
    const unset = { ...FORM, fields: [...FORM.fields, endless], values: {} };

    expect(draftOf(unset)).toMatchObject({ limit: '1', days: '0' });
  });
});

describe('patchOf', () => {
  it('sends only what changed, each as the value its type holds', () => {
    const before = draftOf(FORM);

    const typed = { ...before, limit: '25', loud: 'true', mode: 'slow' };

    expect(patchOf(FORM.fields, before, typed)).toEqual({ limit: 25, loud: true, mode: 'slow' });
  });

  it('leaves a secret nobody typed into out, so the saved one stays', () => {
    const before = draftOf(FORM);

    const patch = patchOf(FORM.fields, before, before);

    expect(patch).toEqual({});
  });

  it('sends a secret once something is typed into it', () => {
    const before = draftOf(FORM);

    const patch = patchOf(FORM.fields, before, { ...before, apiKey: 'k-123' });

    expect(patch).toEqual({ apiKey: 'k-123' });
  });
});

describe('shownFields', () => {
  it('says a secret is set where its value would be', () => {
    const fields = shownFields(FORM, 'Paste a new value to replace it');

    expect(fields[3]?.placeholder).toBe('Paste a new value to replace it');
    expect(fields[0]?.placeholder).toBeUndefined();
  });
});
