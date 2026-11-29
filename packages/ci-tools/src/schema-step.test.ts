import { describe, expect, it } from 'vitest';
import { baselineVersion, nextStep } from './schema-step';

const EMPTY = 'use kroma_sqlite::Step;\n\npub(super) const STEPS: &[Step] = &[];\n';
const THROUGH_THE_MACRO = [
  'use kroma_sqlite::{Run, Step};',
  '',
  'macro_rules! sql_step {',
  '    ($name:literal) => {',
  '        Step {',
  '            name: $name,',
  '            run: Run::Sql(include_str!(concat!("steps/", $name, ".sql"))),',
  '            rebuilds: false,',
  '        }',
  '    };',
  '}',
  '',
  'pub(super) const STEPS: &[Step] = &[',
  '    sql_step!("0002_upgrade_tasks"),',
  '    Step {',
  '        name: "0003_rebuild_items",',
  '        run: Run::Sql(include_str!("steps/0003_rebuild_items.sql")),',
  '        rebuilds: true,',
  '    },',
  '    sql_step!("0004_notification_dedupe"),',
  '];',
  '',
].join('\n');

describe('nextStep', () => {
  it('numbers the first step after the baseline and imports Run for it', () => {
    const step = nextStep(EMPTY, 1, 'users_theme');

    expect(step.name).toBe('0002_users_theme');
    expect(step.file).toBe('steps/0002_users_theme.sql');
    expect(step.steps).toContain('use kroma_sqlite::{Run, Step};');
    expect(step.steps).toContain('run: Run::Sql(include_str!("steps/0002_users_theme.sql")),');
  });

  it('appends after the steps already listed', () => {
    const first = nextStep(EMPTY, 1, 'users_theme');

    const second = nextStep(first.steps, 1, 'drop_legacy_tokens');

    expect(second.version).toBe(3);
    expect(second.steps.indexOf('0002_users_theme')).toBeLessThan(
      second.steps.indexOf('0003_drop_legacy_tokens'),
    );
    expect(second.steps.trimEnd().endsWith('];')).toBe(true);
  });

  it('counts the steps the macro lists and appends the next one through it', () => {
    const step = nextStep(THROUGH_THE_MACRO, 1, 'file_chapters');

    expect(step.name).toBe('0005_file_chapters');
    expect(
      step.steps.endsWith(
        '    sql_step!("0004_notification_dedupe"),\n    sql_step!("0005_file_chapters"),\n];\n',
      ),
    ).toBe(true);
  });

  it('refuses a name that is not snake_case', () => {
    expect(() => nextStep(EMPTY, 1, 'Users-Theme')).toThrow(/snake_case/);
  });
});

describe('baselineVersion', () => {
  it('reads the version the baseline stands for', () => {
    expect(baselineVersion('    baseline_version: 7,\n')).toBe(7);
  });
});
