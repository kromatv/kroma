import type { Readable, Writable } from 'node:stream';
import { isCancel, MultiSelectPrompt } from '@clack/core';
import { drawFrame, type LiveOption } from './live-multiselect-frame';

export interface LiveMultiselect<TValue> {
  upsert(option: LiveOption<TValue>): void;
  status(line: string): void;
  notice(line: string): void;
  answer: Promise<TValue[] | null>;
}

export interface LiveMultiselectOptions {
  message: string;
  status: string;
  input?: Readable;
  output?: Writable;
}

/** Enter answers with whatever is ticked, empty list included, and ctrl-c with null. */
export function liveMultiselect<TValue>({
  message,
  status,
  input,
  output,
}: LiveMultiselectOptions): LiveMultiselect<TValue> {
  const lines = { status, notice: '' };
  const prompt = new GrowingMultiSelect<TValue>({
    options: [],
    input,
    output,
    render() {
      const { state, options, cursor, value: ticked = [] } = this;
      return drawFrame({ message, ...lines, state, options, ticked, cursor, output });
    },
  });

  return {
    upsert: (option) => prompt.upsert(option),
    status(line) {
      lines.status = line;
      prompt.redraw();
    },
    notice(line) {
      lines.notice = line;
      prompt.redraw();
    },
    answer: prompt.ticked(),
  };
}

class GrowingMultiSelect<TValue> extends MultiSelectPrompt<LiveOption<TValue>> {
  redraw(): void {
    this.output.emit('resize');
  }

  upsert(option: LiveOption<TValue>): void {
    const known = this.options.findIndex((candidate) => candidate.value === option.value);
    if (known >= 0) {
      this.options[known] = option;
    } else {
      this.append(option);
    }
    if (this.options[this.cursor]?.disabled) {
      this.cursor = firstTickable(this.options);
    }
    this.redraw();
  }

  // clack toggles whatever the cursor sits on, and the cursor has nowhere to go
  // when every row is disabled, so a row that takes no app is dropped here.
  async ticked(): Promise<TValue[] | null> {
    const answered = await this.prompt();
    if (isCancel(answered)) {
      return null;
    }
    const refused = new Set(
      this.options.filter((option) => option.disabled).map((option) => option.value),
    );
    return (answered ?? []).filter((value) => !refused.has(value));
  }

  private append(option: LiveOption<TValue>): void {
    this.options.push(option);
    if (option.ticked) {
      this.value = [...(this.value ?? []), option.value];
    }
  }
}

function firstTickable<TValue>(options: readonly LiveOption<TValue>[]): number {
  return Math.max(
    options.findIndex((option) => option.disabled !== true),
    0,
  );
}
