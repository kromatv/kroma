import { IconChevronDown } from '@tabler/icons-react';
import { useId } from 'react';
import type { Kind, Shelf } from '#site/lib/workshop/racks';

type Names = Record<Kind | 'nothing', string>;

export interface PickProps<T extends string> {
  name: string;
  shelves: readonly Shelf<T>[];
  value: T;
  /** What each kind of choice is called, and the choice of nothing. */
  names: Names;
  onPick: (value: T) => void;
}

function Arrow() {
  return (
    <IconChevronDown
      size={18}
      stroke={1.75}
      aria-hidden
      className="pointer-events-none absolute bottom-3 end-3 opacity-60"
    />
  );
}

function wordsOf<T extends string>({ kind, options }: Shelf<T>, names: Names) {
  const words = options.map((option) => (
    <option key={option} value={option}>
      {option || names.nothing}
    </option>
  ));
  return kind ? (
    <optgroup key={kind} label={names[kind]}>
      {words}
    </optgroup>
  ) : (
    words
  );
}

/** One of several words. */
export function Pick<T extends string>(props: Readonly<PickProps<T>>) {
  const { name, shelves, value, names, onPick } = props;
  const id = useId();
  const all = shelves.flatMap(({ options }) => options);
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {name}
      </label>
      <select
        id={id}
        value={value}
        onChange={({ target }) => onPick(all[target.selectedIndex] ?? value)}
        className="h-11 w-full cursor-pointer appearance-none rounded-xl bg-white/[0.07] ps-3.5 pe-9 text-base"
      >
        {shelves.map((shelf) => wordsOf(shelf, names))}
      </select>
      <Arrow />
    </div>
  );
}
