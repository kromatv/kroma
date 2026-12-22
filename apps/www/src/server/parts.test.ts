import { describe, expect, it } from 'vitest';
import { inParts } from './parts.ts';

const FILM = '0123456789';
const film = (status = 200) =>
  new Response(status === 200 ? FILM : null, {
    status,
    headers: { 'content-type': 'video/mp4', 'content-length': '10', etag: '"one"' },
  });

const ask = (headers: Record<string, string>, method = 'GET') =>
  inParts(new Request('https://kroma.tv/reel/films-960.mp4', { method, headers }), film());

async function told(answer: Response) {
  return {
    status: answer.status,
    range: answer.headers.get('content-range'),
    length: answer.headers.get('content-length'),
    body: await answer.text(),
  };
}

describe('inParts', () => {
  it.each([
    ['bytes=0-1', 'bytes 0-1/10', '01'],
    ['bytes=4-4', 'bytes 4-4/10', '4'],
    ['bytes=7-', 'bytes 7-9/10', '789'],
    ['bytes=8-500', 'bytes 8-9/10', '89'],
    ['bytes=-3', 'bytes 7-9/10', '789'],
    ['bytes=-500', 'bytes 0-9/10', FILM],
  ])('answers %s with that part and says where it is', async (range, where, body) => {
    const answer = await told(await ask({ range }));

    expect(answer).toEqual({ status: 206, range: where, length: String(body.length), body });
  });

  it('keeps what the file says of itself, and offers parts', async () => {
    const part = await ask({ range: 'bytes=0-1' });
    const whole = await ask({});

    expect(part.headers.get('content-type')).toBe('video/mp4');
    expect(part.headers.get('etag')).toBe('"one"');
    expect(part.headers.get('accept-ranges')).toBe('bytes');
    expect(whole.headers.get('accept-ranges')).toBe('bytes');
  });

  it.each(['bytes=10-', 'bytes=10-12', 'bytes=-0'])('refuses %s, past the end', async (range) => {
    const answer = await told(await ask({ range }));

    expect(answer).toEqual({ status: 416, range: 'bytes */10', length: '0', body: '' });
  });

  it.each(['bytes=5-2', 'bytes=-', 'bytes=0-1,4-5', 'lines=0-1'])(
    'sends the whole file for %s, which it does not follow',
    async (range) => {
      const answer = await told(await ask({ range }));

      expect(answer).toEqual({ status: 200, range: null, length: '10', body: FILM });
    },
  );

  it('sends the whole file when the part would be of another version', async () => {
    const same = await ask({ range: 'bytes=0-1', 'if-range': '"one"' });
    const other = await ask({ range: 'bytes=0-1', 'if-range': '"two"' });

    expect(same.status).toBe(206);
    expect(await told(other)).toEqual({ status: 200, range: null, length: '10', body: FILM });
  });

  it('leaves a file that did not change, or is not there, as it was answered', async () => {
    const request = new Request('https://kroma.tv/reel/films-960.mp4', {
      headers: { range: 'bytes=0-1' },
    });

    expect((await inParts(request, film(304))).status).toBe(304);
    expect((await inParts(request, new Response('gone', { status: 404 }))).status).toBe(404);
  });

  it('sends the headers of the whole file to a HEAD', async () => {
    expect((await ask({ range: 'bytes=0-1' }, 'HEAD')).status).toBe(200);
  });
});
