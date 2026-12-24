import { IconChevronDown } from '@tabler/icons-react';
import { useId } from 'react';

export interface PickProps<T extends string> {
  name: string;
  options: readonly T[];
  value: T;
  /** What the choice of nothing is called. */
  nothing: string;
  onPick: (value: T) => void;
}

function Arrow() {
  return (
    <IconChevronDown
      size={18}
      stroke={1.75}
      aria-hidden
      className="pointer-events-none absolute bottom-3 end-3 text-muted"
    />
  );
}

/** One of several words. */
export function Pick<T extends string>(props: Readonly<PickProps<T>>) {
  const { name, options, value, nothing, onPick } = props;
  const id = useId();
  const words = options.map((option) => (
    <option key={option} value={option}>
      {option || nothing}
    </option>
  ));
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {name}
      </label>
      <select
        id={id}
        value={value}
        onChange={({ target }) => onPick(options[target.selectedIndex] ?? value)}
        className="h-11 w-full cursor-pointer appearance-none rounded-xl bg-white/[0.07] ps-3.5 pe-9 text-base"
      >
        {words}
      </select>
      <Arrow />
    </div>
  );
}
