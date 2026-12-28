import { describe, expect, it } from 'vitest';
import { refusalOf } from './gate';

const JSON_TYPE = { 'content-type': 'application/json' };

function ask(method: string, path: string, headers: Record<string, string> = {}) {
  return refusalOf(new Request(`https://demo.example${path}`, { method, headers }));
}

describe('refusalOf', () => {
  it.each([
    ['GET', '/'],
    ['GET', '/admin/users'],
    ['GET', '/api/admin/updates'],
    ['GET', '/api/admin/sign-in'],
    ['GET', '/api/items/7/stream'],
    ['DELETE', '/api/admin/users/3'],
    ['POST', '/api/admin/jobs/scan/run'],
  ])('lets %s %s through', (method, path) => {
    expect(ask(method, path)).toBeNull();
  });

  it.each([
    ['POST', '/api/admin/store/install'],
    ['POST', '/api/admin/store/install/file'],
    ['DELETE', '/api/admin/store/tv.kroma.torrents'],
    ['POST', '/api/admin/updates/install'],
    ['POST', '/api/admin/server/restart'],
    ['POST', '/api/admin/backup/import'],
    ['GET', '/api/admin/backup/export'],
    ['POST', '/api/admin/settings/smtp-test'],
    ['PUT', '/api/admin/sign-in'],
    ['PUT', '/api/admin/llm'],
    ['POST', '/api/admin/imports'],
    ['GET', '/api/items/7/download'],
    ['GET', '/api/server/direct'],
  ])('keeps %s %s closed', (method, path) => {
    expect(ask(method, path)).toBe('closed');
  });

  it.each([
    ['/api//admin/store/install'],
    ['/api/./admin/store/install'],
    ['/api/admin/%73tore/install'],
    ['/api/admin/store/install/'],
    ['/api/%zz'],
  ])('is not fooled by %s', (path) => {
    expect(ask('POST', path)).toBe('closed');
  });

  it('takes short JSON', () => {
    const headers = { ...JSON_TYPE, 'content-length': '65536' };

    expect(ask('PUT', '/api/admin/settings', headers)).toBeNull();
  });

  it.each([
    ['a file', { 'content-type': 'image/png', 'content-length': '10' }],
    ['a form', { 'content-type': 'multipart/form-data; boundary=x', 'content-length': '10' }],
    ['a long body', { ...JSON_TYPE, 'content-length': '65537' }],
    ['a body of no stated length', JSON_TYPE],
    ['a body in pieces', { ...JSON_TYPE, 'content-length': '5', 'transfer-encoding': 'chunked' }],
    ['a length that is no number', { ...JSON_TYPE, 'content-length': 'many' }],
  ])('refuses %s', (_, headers) => {
    expect(ask('POST', '/api/me/avatar', headers)).toBe('upload');
  });
});
