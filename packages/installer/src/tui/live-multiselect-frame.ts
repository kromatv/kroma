import type { Writable } from 'node:stream';
import { styleText } from 'node:util';
import {
  formatInstructionFooter,
  limitOptions,
  S_BAR,
  S_CHECKBOX_ACTIVE,
  S_CHECKBOX_INACTIVE,
  S_CHECKBOX_SELECTED,
  symbol,
} from '@clack/prompts';

export interface LiveOption<TValue> {
  value: TValue;
  label: string;
  hint?: string;
  disabled?: boolean;
  ticked?: boolean;
}

export interface LiveFrame<TValue> {
  message: string;
  status: string;
  notice: string;
  state: Parameters<typeof symbol>[0];
  options: LiveOption<TValue>[];
  ticked: readonly TValue[];
  cursor: number;
  output?: Writable;
}

const BAR_COLUMNS = 3;
const KEYS = [
  `${dim('↑/↓')} moves`,
  `${dim('space')} ticks`,
  `${dim('enter')} installs`,
  `${dim('ctrl-c')} quits`,
].join(', ');

/** The list as the terminal shows it, or the one line that recalls the answer once it is given. */
export function drawFrame<TValue>(frame: LiveFrame<TValue>): string {
  const { message, state, options, ticked } = frame;
  const head = `${styleText('gray', S_BAR)}\n${symbol(state)}  ${message}\n`;
  if (state === 'submit' || state === 'cancel') {
    return `${head}${styleText('gray', S_BAR)}  ${recap(options, ticked, state)}`;
  }

  const bar = `${styleText('cyan', S_BAR)}  `;
  const under = [
    ...(frame.notice ? [`${bar}${dim(frame.notice)}`] : []),
    ...formatInstructionFooter([frame.status, KEYS], true),
  ];
  const rows = limitOptions({
    options,
    cursor: frame.cursor,
    output: frame.output,
    columnPadding: BAR_COLUMNS,
    rowPadding: head.split('\n').length + under.length + 1,
    style: (option, active) => row(option, { active, ticked: ticked.includes(option.value) }),
  });
  const nextRow = `\n${bar}`;
  return `${head}${bar}${rows.join(nextRow)}\n${under.join('\n')}\n`;
}

interface Mark {
  active: boolean;
  ticked: boolean;
}

function row<TValue>(option: LiveOption<TValue>, { active, ticked }: Mark): string {
  const note = option.hint ? `(${option.hint})` : '';
  const hint = note ? ` ${dim(note)}` : '';
  if (option.disabled) {
    const label = styleText(['strikethrough', 'gray'], option.label);
    return `${styleText('gray', S_CHECKBOX_INACTIVE)} ${label}${hint}`;
  }
  if (ticked) {
    const label = active ? option.label : dim(option.label);
    return `${styleText('green', S_CHECKBOX_SELECTED)} ${label}${hint}`;
  }
  if (active) {
    return `${styleText('cyan', S_CHECKBOX_ACTIVE)} ${option.label}${hint}`;
  }
  return `${dim(S_CHECKBOX_INACTIVE)} ${dim(option.label)}${hint}`;
}

function recap<TValue>(
  options: readonly LiveOption<TValue>[],
  ticked: readonly TValue[],
  state: 'submit' | 'cancel',
): string {
  const chosen = options.filter((option) => ticked.includes(option.value));
  if (state === 'cancel') {
    return chosen.map((option) => struck(option.label)).join(dim(', '));
  }
  if (chosen.length === 0) {
    return dim('none');
  }
  return chosen.map((option) => dim(option.label)).join(dim(', '));
}

function dim(text: string): string {
  return styleText('dim', text);
}

function struck(text: string): string {
  return styleText(['strikethrough', 'dim'], text);
}
