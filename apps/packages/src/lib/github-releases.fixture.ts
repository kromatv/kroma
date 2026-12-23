export function answerRelease(releases: readonly { tag_name: string }[], url: string): Response {
  const tag = /\/releases\/tags\/(.+)$/.exec(url)?.[1];
  const asked = releases.find((release) =>
    tag === undefined ? release.tag_name !== 'canary' : release.tag_name === tag,
  );
  return asked ? Response.json(asked) : new Response('', { status: 404 });
}
