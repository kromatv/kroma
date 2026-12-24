import { useId } from 'react';

export interface DialProps {
  name: string;
  /** From 0 to 1. */
  value: number;
  /** What the value means, in words or in numbers. */
  reads?: string;
  onTurn: (value: number) => void;
}

/** One thing a reader turns up or down. */
export function Dial({ name, value, reads, onTurn }: Readonly<DialProps>) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <label htmlFor={id} className="font-semibold">
          {name}
        </label>
        {reads ? (
          <output htmlFor={id} className="tabular-nums text-muted">
            {reads}
          </output>
        ) : null}
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={value}
        aria-valuetext={reads}
        onChange={(event) => onTurn(event.target.valueAsNumber)}
        className="h-11 w-full cursor-pointer accent-white"
      />
    </div>
  );
}
