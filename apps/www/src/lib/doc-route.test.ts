import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { guideHead, loadGuide } from '#site/lib/doc-route';
import { getLocale, overwriteGetLocale } from '#site/paraglide/runtime';

const read = getLocale;

beforeAll(() => {
  overwriteGetLocale(() => 'en');
});

afterAll(() => {
  overwriteGetLocale(read);
});

describe('the route of a guide', () => {
  it('loads what the guide says of itself, without its body', () => {
    const { meta } = loadGuide('index');

    expect(meta).toMatchObject({ slug: 'index', path: '/docs' });
    expect(meta).not.toHaveProperty('Component');
  });

  it('has no page for a guide nobody wrote', () => {
    expect(() => loadGuide('nowhere')).toThrow(expect.objectContaining({ isNotFound: true }));
  });

  it.each([
    ['index', 'website'],
    ['configuration', 'article'],
  ])('shares the guide "%s" as %s', (slug, content) => {
    expect(guideHead(loadGuide(slug))).toMatchObject({
      meta: expect.arrayContaining([{ property: 'og:type', content }]),
    });
  });

  it('has an empty head until the guide is loaded', () => {
    expect(guideHead(undefined)).toEqual({});
  });
});
