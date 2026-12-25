import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { replies } from '../replies.fixture';
import { AscError, ascClient } from './asc-client';
import { ascToken } from './asc-token';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));
vi.mock('./asc-token', () => ({ ascToken: vi.fn(async () => 'signed') }));

const key = { keyId: 'k', issuerId: 'i', privateKey: 'p' };

const refusal = (status: number, detail: string) =>
  Response.json({ errors: [{ code: 'STATE_ERROR', detail }] }, { status });

describe('ascClient', () => {
  it('sends the bearer token and checks the answer against the schema', async () => {
    const fetcher = replies(Response.json({ data: [{ id: '42' }] }));

    const asc = ascClient(key, fetcher);
    const body = await asc.get(
      'apps?limit=1',
      z.object({ data: z.array(z.object({ id: z.string() })) }),
    );

    expect(body).toEqual({ data: [{ id: '42' }] });
    expect(fetcher).toHaveBeenCalledWith('https://api.appstoreconnect.apple.com/v1/apps?limit=1', {
      method: 'GET',
      headers: { authorization: 'Bearer signed', 'content-type': 'application/json' },
      body: undefined,
    });
  });

  it('tries again when Apple is busy, and posts the body as JSON', async () => {
    const fetcher = replies(refusal(503, 'busy'), new Response(null, { status: 204 }));

    await ascClient(key, fetcher).post('betaGroups/g/relationships/builds', { data: [] });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[1].body).toBe('{"data":[]}');
  });

  it('signs a new token and tries again when Apple turns one down', async () => {
    const fetcher = replies(
      refusal(401, 'Provide a properly configured and signed bearer token'),
      Response.json({ data: [] }),
    );
    vi.mocked(ascToken).mockClear();

    const body = await ascClient(key, fetcher).get('apps', z.unknown());

    expect(body).toEqual({ data: [] });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(ascToken).toHaveBeenCalledTimes(2);
  });

  it("gives up at once on a refusal, with Apple's own words", async () => {
    const fetcher = replies(refusal(409, 'Build is already in review'));

    const sent = ascClient(key, fetcher).post('betaAppReviewSubmissions?x=1', {});

    await expect(sent).rejects.toThrow(
      new AscError(409, 'Build is already in review', 'POST betaAppReviewSubmissions'),
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('says what each part of a submission still lacks', async () => {
    const refused = Response.json(
      {
        errors: [
          {
            code: 'STATE_ERROR.ENTITY_STATE_INVALID',
            detail: 'The version is not in valid state.',
            meta: {
              associatedErrors: {
                '/v1/appStoreVersions/v': [
                  { code: 'ENTITY_ERROR', detail: 'An age rating is missing.' },
                  { code: 'NO_PRICE' },
                ],
              },
            },
          },
        ],
      },
      { status: 409 },
    );

    const sent = ascClient(key, replies(refused)).post('reviewSubmissionItems', {});

    await expect(sent).rejects.toThrow(
      'The version is not in valid state.; An age rating is missing.; NO_PRICE',
    );
  });

  it('changes a resource with its body and deletes one without', async () => {
    const fetcher = replies(
      Response.json({ data: { id: 's' } }),
      new Response(null, { status: 204 }),
    );
    const asc = ascClient(key, fetcher);

    await asc.patch('appScreenshots/s', { data: { id: 's' } });
    await asc.remove('appScreenshots/s');

    expect(fetcher.mock.calls.map(([url, init]) => [init.method, url, init.body])).toEqual([
      ['PATCH', 'https://api.appstoreconnect.apple.com/v1/appScreenshots/s', '{"data":{"id":"s"}}'],
      ['DELETE', 'https://api.appstoreconnect.apple.com/v1/appScreenshots/s', undefined],
    ]);
  });

  it('stops after four attempts when Apple stays down', async () => {
    const fetcher = replies(...Array.from({ length: 4 }, () => refusal(500, 'down')));

    await expect(ascClient(key, fetcher).get('apps', z.unknown())).rejects.toThrow(
      /answered 500: down/,
    );
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
});
