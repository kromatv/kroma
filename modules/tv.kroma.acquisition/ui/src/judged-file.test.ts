import { describe, expect, it } from 'vitest';
import { fileName, fileUnit, verdictOf } from './judged-file';
import type { JudgedFile } from './judgement-schemas';
import { goalOf } from './quality-target';
import { evaluation, profile } from './rules.fixtures';

const judged = (over: Partial<JudgedFile> = {}): JudgedFile => ({
  fileId: 'f1',
  evaluation: evaluation('webdl-1080p', 1),
  belowTarget: false,
  ...over,
});

const KEEP = goalOf(profile({ upgradesAllowed: false }), []);
const TARGET = goalOf(profile(), []);

describe('verdictOf', () => {
  it('keeps every file of a profile that never upgrades', () => {
    expect(verdictOf(judged({ belowTarget: true }), KEEP)).toBe('kept');
    expect(verdictOf(judged(), KEEP)).toBe('kept');
  });

  it('tells a file under its goal from one that reached it', () => {
    expect(verdictOf(judged({ belowTarget: true }), TARGET)).toBe('below');
    expect(verdictOf(judged(), TARGET)).toBe('reached');
  });

  it('believes the server while the profile is unknown', () => {
    expect(verdictOf(judged({ belowTarget: true }), null)).toBe('below');
    expect(verdictOf(judged(), null)).toBe('reached');
  });
});

describe('fileName', () => {
  it('drops the folders of a path', () => {
    expect(fileName(judged({ relPath: 'Dune/Dune.mkv' }))).toBe('Dune.mkv');
  });

  it('falls back to the id of a file with no path', () => {
    expect(fileName(judged({ relPath: null }))).toBe('f1');
  });

  it('shows a path that ends in a slash whole', () => {
    expect(fileName(judged({ relPath: 'Dune/' }))).toBe('Dune/');
  });
});

describe('fileUnit', () => {
  it('names nothing for a film', () => {
    expect(fileUnit(judged())).toBeNull();
    expect(fileUnit(judged({ season: null, episode: 7 }))).toBeNull();
  });

  it('names the season, the episode or the run a file holds', () => {
    expect(fileUnit(judged({ season: 0 }))).toBe('S00');
    expect(fileUnit(judged({ season: 1, episode: 7 }))).toBe('S01E07');
    expect(fileUnit(judged({ season: 1, episode: 7, episodeEnd: 9 }))).toBe('S01E07-E09');
  });
});
