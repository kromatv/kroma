import { z } from 'zod';
import { ConfigField } from './v2.ts';

const KEY = /^[a-z][a-zA-Z0-9]*$/;
const DECIMAL = /^-?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

const Declared = ConfigField.extend({
  key: z
    .string()
    .regex(KEY, 'a setting key is a lowercase letter, then letters and digits')
    .describe(
      'The name the module reads the value under, and part of where the server keeps it: <module id>/<key>.',
    ),
  label: z.string().describe("A key in the module's locales/ for the field's name."),
  default: z
    .string()
    .nullish()
    .describe(
      'The value before the admin saves one, written as a string whatever the type ("10", "true"), so a server that predates settings still reads the manifest.',
    ),
  min: z.number().nullish().describe('The smallest number the setting takes.'),
  max: z.number().nullish().describe('The largest number the setting takes.'),
  help: z
    .string()
    .nullish()
    .describe("A key in the module's locales/ for one line drawn under the field."),
});

type Value = string | number | boolean;

const READERS: Record<Setting['type'], (raw: string) => Value | undefined> = {
  string: (raw) => raw,
  select: (raw) => raw,
  bool: (raw) => (raw === 'true' || raw === 'false' ? raw === 'true' : undefined),
  number: (raw) => (DECIMAL.test(raw) ? Number(raw) : undefined),
};

function admits(setting: Setting, value: Value): boolean {
  if (typeof value === 'number') {
    return value >= (setting.min ?? -Infinity) && value <= (setting.max ?? Infinity);
  }
  return setting.type !== 'select' || Boolean(setting.options?.includes(String(value)));
}

function defaultProblem(setting: Setting): string | null {
  if (setting.default == null) {
    return null;
  }
  const value = READERS[setting.type](setting.default);
  if (value === undefined) {
    return 'the default does not read as its type';
  }
  return admits(setting, value) ? null : 'the default is outside its bounds or its options';
}

const SHAPE_RULES: [(setting: Setting) => boolean, string][] = [
  [(s) => s.type === 'select' && !s.options?.length, 'a select lists its options'],
  [
    (s) => s.type !== 'number' && (s.min != null || s.max != null),
    'only a number has a min or a max',
  ],
  [(s) => (s.min ?? -Infinity) > (s.max ?? Infinity), 'min is above max'],
  [(s) => Boolean(s.secret) && s.type !== 'string', 'only a string can be secret'],
  [
    (s) => Boolean(s.secret) && s.default != null,
    'a secret has no default: the manifest is public',
  ],
];

function shapeProblem(setting: Setting): string | null {
  return SHAPE_RULES.find(([broken]) => broken(setting))?.[1] ?? null;
}

type Setting = z.infer<typeof Declared>;

/** One setting a module declares under `config`: the field an engine's add form
 *  is drawn from, plus the bounds of a number and a line of help. */
export const ConfigSetting = Declared.superRefine((setting, ctx) => {
  const problem = shapeProblem(setting) ?? defaultProblem(setting);
  if (problem) {
    ctx.addIssue({ code: 'custom', message: `${setting.key}: ${problem}` });
  }
});
export type ConfigSetting = z.infer<typeof ConfigSetting>;

/** A module's `config`: each key declared once. */
export const ConfigSettings = z.array(ConfigSetting).superRefine((settings, ctx) => {
  const keys = settings.map((s) => s.key);
  const twice = keys.find((key, i) => keys.indexOf(key) !== i);
  if (twice !== undefined) {
    ctx.addIssue({ code: 'custom', message: `${twice} is declared twice` });
  }
});
