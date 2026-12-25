import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError } from '../json-call';
import { replies } from '../replies.fixture';
import { playClient } from './play-client';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

const APP = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/tv.kroma.app';
const Id = z.object({ id: z.string() });

const refusal = (status: number, message: string) =>
  Response.json({ error: { code: status, message, status: 'X' } }, { status });

describe('playClient', () => {
  it('reads, opens and writes with the token it was given', async () => {
    const fetcher = replies(
      Response.json({ id: 'read' }),
      Response.json({ id: 'opened' }),
      Response.json({}),
    );
    const play = playClient('granted', fetcher);

    const read = await play.get('edits/1', Id);
    const opened = await play.post('edits', Id);
    await play.put('edits/1/tracks/production', { track: 'production' });

    expect([read, opened]).toEqual([{ id: 'read' }, { id: 'opened' }]);
    expect(fetcher.mock.calls).toEqual([
      [
        `${APP}/edits/1`,
        { method: 'GET', headers: { authorization: 'Bearer granted' }, body: undefined },
      ],
      [
        `${APP}/edits`,
        { method: 'POST', headers: { authorization: 'Bearer granted' }, body: undefined },
      ],
      [
        `${APP}/edits/1/tracks/production`,
        {
          method: 'PUT',
          headers: { authorization: 'Bearer granted', 'content-type': 'application/json' },
          body: '{"track":"production"}',
        },
      ],
    ]);
  });

  it('sends a file as it is, to the upload address', async () => {
    const fetcher = replies(Response.json({ id: 'b' }));
    const file = Buffer.from('bundle');

    await playClient('granted', fetcher).upload('edits/1/bundles', file, Id);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/tv.kroma.app/edits/1/bundles?uploadType=media',
    );
    expect(init).toEqual({
      method: 'POST',
      headers: { authorization: 'Bearer granted', 'content-type': 'application/octet-stream' },
      body: file,
    });
  });

  it.each([[429], [503]])('tries again when Google answers %i', async (status) => {
    const fetcher = replies(refusal(status, 'busy'), Response.json({ id: 'e' }));

    expect(await playClient('granted', fetcher).post('edits', Id)).toEqual({ id: 'e' });
  });

  it.each([[403], [500]])("gives up on %i, with Google's own words", async (status) => {
    const fetcher = replies(refusal(status, 'The caller does not have permission'));

    await expect(playClient('granted', fetcher).post('edits/1:commit', Id)).rejects.toThrow(
      new ApiError(
        status,
        'The caller does not have permission',
        'Google Play POST edits/1:commit',
      ),
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('says when a refusal carries no reason', async () => {
    const fetcher = replies(Response.json({}, { status: 404 }));

    await expect(playClient('granted', fetcher).get('edits/1', Id)).rejects.toThrow(
      'Google Play GET edits/1 answered 404: no error detail',
    );
  });
});
