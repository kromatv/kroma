import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { callOf, rawInit, readInit, targetOf, uploadInit, writeInit } from './request-call';

const Item = z.object({ id: z.string() });

describe('the arguments after a path', () => {
  it('are a response schema and the options', () => {
    const options = { params: { id: 'a b' }, query: { page: 2 } };

    expect(callOf('/items/:id', [Item, options])).toEqual({
      target: '/items/a%20b?page=2',
      response: Item,
      options,
    });
  });

  it('may leave out the schema, for a call that reads no answer', () => {
    const options = { body: { on: true } };

    expect(callOf('/push', [options])).toEqual({ target: '/push', response: undefined, options });
  });

  it('may leave out the options', () => {
    expect(callOf('/items', [Item])).toMatchObject({ response: Item, options: undefined });
    expect(callOf('/push', [])).toEqual({
      target: '/push',
      response: undefined,
      options: undefined,
    });
  });
});

it('refuses a path whose parameter was not given', () => {
  expect(() => targetOf('/items/:id')).toThrow('path /items/:id has no value for :id');
});

describe('what a request carries', () => {
  const headers = { 'x-one': '1', 'x-none': undefined };

  it('is its headers and its cache mode when it reads', () => {
    expect(readInit({ headers, cache: 'no-cache' })).toEqual({
      headers: { 'x-one': '1' },
      cache: 'no-cache',
    });
  });

  it('is a JSON body with its content type when it writes one', () => {
    expect(writeInit('PUT', { headers, body: { id: 'i1' } })).toEqual({
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-one': '1' },
      body: '{"id":"i1"}',
    });
  });

  it('goes on without its page when it is asked to', () => {
    expect(writeInit('PUT', { body: {}, keepalive: true })).toMatchObject({ keepalive: true });
  });

  it('is a null body when null is what it writes', () => {
    expect(writeInit('POST', { body: null })).toMatchObject({ body: 'null' });
  });

  it('lets a caller name another content type', () => {
    const init = writeInit('POST', {
      headers: { 'content-type': 'application/vnd.kroma+json' },
      body: {},
    });

    expect(init.headers).toEqual({ 'content-type': 'application/vnd.kroma+json' });
  });

  it('names no content type when it writes nothing', () => {
    expect(writeInit('DELETE')).toEqual({ method: 'DELETE', headers: {} });
  });

  it('is the file itself under its own type when it uploads', () => {
    const { signal } = new AbortController();
    const avatar = new Blob(['x'], { type: 'image/png' });

    expect(uploadInit(avatar, { headers, signal })).toEqual({
      method: 'POST',
      headers: { 'content-type': 'image/png', 'x-one': '1' },
      body: avatar,
      signal,
    });
  });

  it('calls a file of no known type plain bytes', () => {
    expect(uploadInit(new Blob(['x'])).headers).toEqual({
      'content-type': 'application/octet-stream',
    });
  });

  it('is only its headers and its signal when the answer is read raw', () => {
    const { signal } = new AbortController();

    expect(rawInit({ headers, signal, cache: 'no-store' })).toEqual({
      headers: { 'x-one': '1' },
      signal,
    });
  });
});
