import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { borrowedRules, mirrorConfig } from './oxlint-config';
import { activeRules } from './quality-profile';
import { properties } from './sonar-properties';
import { nativeRules } from './sonarjs-rules';

const OUTPUT = '.oxlintrc.sonar.json';
const Base = z.object({ ignorePatterns: z.array(z.string()) });

const active = await activeRules();
const native = nativeRules(active);
const { ignorePatterns } = Base.parse(JSON.parse(readFileSync('.oxlintrc.json', 'utf8')));
const props = properties(readFileSync('sonar-project.properties', 'utf8'));
const config = mirrorConfig({ active, native, props, ignorePatterns });

writeFileSync(OUTPUT, `${JSON.stringify(config, null, 2)}\n`);
console.log(
  `${OUTPUT}: ${native.length} Sonar rules, ${borrowedRules(active).length} borrowed, ${config.overrides.length} per-file ignores`,
);
