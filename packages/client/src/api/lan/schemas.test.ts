import { describe, expect, it } from 'vitest';
import { ServerEvent } from '../events';
import { LAN_MAX_BODY, LAN_MAX_HEADERS, LanClientMessage, LanRequest } from './schemas';

const REQUEST = {
  type: 'lan.request',
  requestId: 'f'.repeat(64),
  module: 'tv.kroma.lights',
  url: 'https://192.168.1.20/api/u/groups/1/action',
  method: 'PUT',
  headers: { 'hue-application-key': 'app-key-1' },
  body: '{"on":true}',
  key: 'sha256//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
};

describe('a request through a television on the wire', () => {
  it('reads the frame the server sends, with and without headers, a body and a key', () => {
    const bare = {
      type: REQUEST.type,
      requestId: REQUEST.requestId,
      module: REQUEST.module,
      url: REQUEST.url,
      method: 'GET',
    };

    expect(ServerEvent.parse(REQUEST)).toEqual(REQUEST);
    expect(LanRequest.parse(bare)).toEqual(bare);
  });

  it('refuses more headers than a request carries, and a nameless one', () => {
    const many = Object.fromEntries(
      Array.from({ length: LAN_MAX_HEADERS + 1 }, (_, at) => [`x-${at}`, '1']),
    );

    expect(LanRequest.safeParse({ ...REQUEST, headers: many }).success).toBe(false);
    expect(LanRequest.safeParse({ ...REQUEST, headers: { '': '1' } }).success).toBe(false);
  });

  it('refuses another method and a body past the limit', () => {
    expect(LanRequest.safeParse({ ...REQUEST, method: 'PATCH' }).success).toBe(false);
    expect(LanRequest.safeParse({ ...REQUEST, body: 'x'.repeat(LAN_MAX_BODY + 1) }).success).toBe(
      false,
    );
  });

  it('reads a hello, an answer and a failure, and refuses a failure it does not know', () => {
    const answer = { type: 'lan.answer', requestId: 'r1', status: 200, body: '[]', key: 'k' };
    const failure = { type: 'lan.answer', requestId: 'r1', failure: 'declined' };

    expect(LanClientMessage.parse({ type: 'lan.hello' })).toEqual({ type: 'lan.hello' });
    expect(LanClientMessage.parse(answer)).toEqual(answer);
    expect(LanClientMessage.parse(failure)).toEqual(failure);
    expect(LanClientMessage.safeParse({ ...failure, failure: 'lost' }).success).toBe(false);
  });
});
