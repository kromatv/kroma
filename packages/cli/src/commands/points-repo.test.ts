import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { moduleDirs, openProject } from '../project';
import { repoRoot } from '../scaffold/versions';
import { pointsFindings } from './points-check';

describe('the point contracts in this repository', () => {
  it('hold against their manifests, their pins and their definers', () => {
    const repo = repoRoot(import.meta.dirname) ?? '';

    const errors = moduleDirs(join(repo, 'modules'))
      .map(openProject)
      .flatMap((project) =>
        pointsFindings(project)
          .filter((finding) => finding.level === 'error')
          .map((finding) => `${project.manifest.id}: ${finding.text}`),
      );

    expect(errors).toEqual([]);
  });
});
