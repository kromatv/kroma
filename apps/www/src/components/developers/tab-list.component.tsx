import type { KeyboardEvent } from 'react';
import { tabAfter } from '#site/lib/developers/tab-after';

export interface TabChoice<T extends string> {
  id: T;
  label: string;
}

export interface TabListProps<T extends string> {
  /** What the choices are about, for a reader who does not see them. */
  label: string;
  choices: readonly TabChoice<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The `id` of what a choice changes. */
  controls: string;
}

interface TabProps<T extends string> {
  choice: TabChoice<T>;
  isOn: boolean;
  controls: string;
  onChoose: (id: T) => void;
}

function Tab<T extends string>({ choice, isOn, controls, onChoose }: Readonly<TabProps<T>>) {
  return (
    <button
      type="button"
      role="tab"
      data-tab={choice.id}
      aria-selected={isOn}
      aria-controls={controls}
      tabIndex={isOn ? 0 : -1}
      onClick={() => onChoose(choice.id)}
      className="dev-tab"
    >
      {choice.label}
    </button>
  );
}

function followKey<T extends string>(
  event: KeyboardEvent<HTMLDivElement>,
  { choices, value, onChange }: Readonly<TabListProps<T>>,
) {
  const list = event.currentTarget;
  const isMirrored = getComputedStyle(list).direction === 'rtl';
  const ids = choices.map(({ id }) => id);
  const next = tabAfter(ids, value, { key: event.key, isMirrored });
  if (next !== undefined) {
    event.preventDefault();
    onChange(next);
    list.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  }
}

/** A row of choices of which one is on, moved through with the arrow keys. */
export function TabList<T extends string>(props: Readonly<TabListProps<T>>) {
  const { label, choices, value, onChange, controls } = props;
  return (
    <div
      role="tablist"
      aria-label={label}
      tabIndex={-1}
      className="dev-tabs"
      onKeyDown={(event) => followKey(event, props)}
    >
      {choices.map((choice) => (
        <Tab
          key={choice.id}
          choice={choice}
          isOn={choice.id === value}
          controls={controls}
          onChoose={onChange}
        />
      ))}
    </div>
  );
}
