import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ModuleScreenshots } from './module-screenshots.component';

const SITE = 'https://modules.kroma.tv/';
const REPO = join(import.meta.dirname, '../../../..');
const PUBLIC = join(REPO, 'apps/modules/public');

const Pictured = z.object({ screenshots: z.array(z.string()).default([]) });
const Manifest = Pictured.extend({ translations: z.record(z.string(), Pictured) });

function firstPartyPictures(): string[] {
  return readdirSync(join(REPO, 'modules'))
    .map((id) => join(REPO, 'modules', id, 'module.json'))
    .filter((path) => existsSync(path))
    .map((path) => Manifest.parse(JSON.parse(readFileSync(path, 'utf8'))))
    .flatMap(({ screenshots, translations }) => [
      screenshots,
      Object.values(translations).flatMap((words) => words.screenshots),
    ])
    .flat();
}

function servedPictures(): string[] {
  const folder = join(PUBLIC, 'screenshots');
  return readdirSync(folder).flatMap((id) =>
    readdirSync(join(folder, id)).map((name) => `${SITE}screenshots/${id}/${name}`),
  );
}

describe('ModuleScreenshots', () => {
  it('names each picture by its place among them', () => {
    render(<ModuleScreenshots addresses={[`${SITE}a.webp`, `${SITE}b.webp`]} />);

    const names = screen.getAllByRole('button').map((tile) => tile.getAttribute('aria-label'));

    expect(names).toEqual(['Screenshot 1 of 2', 'Screenshot 2 of 2']);
  });

  it('draws nothing for a module that shows no picture', () => {
    const { container } = render(<ModuleScreenshots addresses={[]} />);

    expect(container.childElementCount).toBe(0);
  });

  it('serves every picture the first-party modules name, and no other', () => {
    expect(new Set(firstPartyPictures())).toEqual(new Set(servedPictures()));
  });
});
