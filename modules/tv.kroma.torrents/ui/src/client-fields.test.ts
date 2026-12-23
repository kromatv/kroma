import { describe, expect, it } from 'vitest';
import {
  clientBody,
  declaredValues,
  FALLBACK_FIELDS,
  fieldsOf,
  keepsSecrets,
  withFolders,
} from './client-fields';

const NOTHING = {
  name: null,
  url: null,
  username: null,
  password: null,
  settings: {},
  folders: null,
};

describe('clientBody', () => {
  it('puts a field the engine declared beyond the credentials under settings', () => {
    const body = clientBody({ name: 'SAB', url: ' http://nas:8080 ', apiKey: 'k' });

    expect(body).toEqual({
      name: 'SAB',
      url: 'http://nas:8080',
      username: null,
      password: null,
      settings: { apiKey: 'k' },
      folders: null,
    });
  });

  it('keeps the credentials out of settings', () => {
    const body = clientBody({ url: 'http://nas:6789', username: ' kroma ', password: 'p' });

    expect(body.username).toBe('kroma');
    expect(body.password).toBe('p');
    expect(body.settings).toEqual({});
  });

  it('sends an empty password as none, so the stored one is kept', () => {
    expect(clientBody({ url: 'u', password: '' }).password).toBeNull();
  });
});

describe('clientBody, for a form that leaves things out', () => {
  it('sends a blank name and address as none, and a cleared user name as cleared', () => {
    const body = clientBody({ name: ' ', url: ' ', username: ' ' });

    expect(body).toEqual({ ...NOTHING, username: '' });
  });

  it('sends none of what the form never asked', () => {
    const body = clientBody({});

    expect(body).toEqual(NOTHING);
  });
});

describe('clientBody, for the two names of a folder', () => {
  it.each([
    [
      { remoteFolder: '/data', localFolder: '/media' },
      { remote: '/data', local: '/media' },
    ],
    [{ remoteFolder: '/data' }, { remote: '/data', local: '' }],
    [{ localFolder: '/media' }, { remote: '', local: '/media' }],
  ])('sends %j as one mapping, a name left out as empty', (values, folders) => {
    const body = clientBody(values);

    expect(body).toEqual({ ...NOTHING, folders });
  });
});

describe('withFolders', () => {
  it('asks for both names of the folder after what the engine asks for', () => {
    const fields = withFolders(FALLBACK_FIELDS, (key) => `in words: ${key}`);

    expect(fields.map(({ key, label, help }) => [key, label, help])).toEqual([
      ['url', 'field.url', undefined],
      ['username', 'field.username', undefined],
      ['password', 'field.password', undefined],
      ['remoteFolder', 'in words: dlclients.remoteFolder', undefined],
      ['localFolder', 'in words: dlclients.localFolder', 'in words: dlclients.foldersHelp'],
    ]);
  });
});

describe('keepsSecrets', () => {
  it.each([
    [true, [], true],
    [false, ['apiKey'], true],
    [false, [], false],
  ])('with a password %s and the settings %j is %s', (hasPassword, configuredSettings, kept) => {
    expect(keepsSecrets({ hasPassword, configuredSettings })).toBe(kept);
  });
});

describe('fieldsOf', () => {
  it('takes the fields the engine of that kind declares', () => {
    const fields = [{ key: 'token', label: 'field.token', type: 'string' as const }];
    const engines = [
      { point: 'client', id: 'deluge', fields: [] },
      { point: 'client', id: 'sab', fields },
    ];

    expect(fieldsOf(engines, 'sab')).toBe(fields);
  });

  it('falls back to a URL and credentials when no enabled engine describes the client', () => {
    expect(fieldsOf([], 'deluge')).toEqual([
      { key: 'url', label: 'field.url', type: 'string', required: true },
      { key: 'username', label: 'field.username', type: 'string' },
      { key: 'password', label: 'field.password', type: 'string', secret: true },
    ]);
  });
});

describe('declaredValues', () => {
  it('sends every declared field, empty when it was left untouched', () => {
    const fields = fieldsOf([], 'x');

    expect(declaredValues(fields, { url: 'u' })).toEqual({ url: 'u', username: '', password: '' });
  });
});
