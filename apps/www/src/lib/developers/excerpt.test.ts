import { describe, expect, it } from 'vitest';
import type { SourceFile } from '#site/lib/developers/example-files';
import { excerpt } from './excerpt';

const fileOf = (code: string): SourceFile => ({
  path: 'server/src/lib.rs',
  code,
  lines: code.split('\n').map((text) => [{ text, kind: 'plain' }]),
});

const RUST = `use kroma::prelude::*;

impl Module for Tonight {
    #[kroma::get("/kept")]
    #[kroma::cached]
    async fn list(
        ctx: Ctx,
    ) -> Result<Vec<Kept>> {
        ctx.store().all().await
    }
}`;

describe('excerpt', () => {
  it('takes a function with its attributes, moved to the margin', () => {
    const { code, lines } = excerpt(fileOf(RUST), 'async fn list');

    expect(code).toBe(`#[kroma::get("/kept")]
#[kroma::cached]
async fn list(
    ctx: Ctx,
) -> Result<Vec<Kept>> {
    ctx.store().all().await
}`);
    expect(lines.map((words) => words.map(({ text }) => text).join('')).join('\n')).toBe(code);
  });

  it('takes one property of a manifest', () => {
    const manifest =
      '{\n  "name": "Tonight",\n  "ui": {\n    "home": ["row"]\n  },\n  "icon": "moon"\n}';

    expect(excerpt(fileOf(manifest), '"ui"').code).toBe('"ui": {\n  "home": ["row"]\n},');
    expect(excerpt(fileOf(manifest), '"name"').code).toBe('"name": "Tonight",');
  });

  it('takes the line alone when nothing closes it', () => {
    expect(excerpt(fileOf('pub mod kept\npub mod row'), 'kept').code).toBe('pub mod kept');
  });

  it('says so when the example no longer holds the line', () => {
    expect(() => excerpt(fileOf(RUST), 'fn pick')).toThrow('No line holds fn pick');
  });
});
