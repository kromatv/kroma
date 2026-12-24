import { useId } from 'react';

export interface ChoiceProps<T extends string> {
  /** What is being chosen, for a reader who cannot see it. */
  name: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChoose: (value: T) => void;
}

/** A few short answers in one pill, one of them taken. */
export function Choice<T extends string>({
  name,
  options,
  value,
  onChoose,
}: Readonly<ChoiceProps<T>>) {
  const group = useId();
  const room = options.length > 3 ? 'px-2.5 sm:px-5' : 'px-5';
  return (
    <fieldset className="inline-flex rounded-full bg-white/[0.07] p-1">
      <legend className="sr-only">{name}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={`cursor-pointer rounded-full py-2.5 text-center text-sm font-semibold text-muted transition-colors duration-200 hover:text-text has-checked:bg-white has-checked:text-black has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white ${room}`}
        >
          <input
            type="radio"
            name={group}
            checked={option.value === value}
            onChange={() => onChoose(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}
