import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { lazy, useId, useState } from 'react';
import { Exhibit } from '#site/components/workshop/exhibit.component';
import { Pick } from '#site/components/workshop/pick.component';
import type { Kind } from '#site/lib/workshop/racks';
import {
  another,
  CHOICES,
  FIRST,
  type Outfit,
  type Rack,
  WHO,
  written,
} from '#site/lib/workshop/wardrobe';

const LiveDressingRoom = lazy(() =>
  import('#site/components/workshop/live-dressing-room.component').then((mod) => ({
    default: mod.LiveDressingRoom,
  })),
);

const RACKS = [
  'mood',
  'move',
  'head',
  'face',
  'neck',
  'hand',
  'around',
] as const satisfies readonly Rack[];

export interface DressingRoomProps {
  label: string;
  caption: string;
  /** What each choice and each kind of it is called, the one of nothing, and the button that
   *  leaves it to chance. */
  names: Record<keyof Outfit | Kind | 'nothing' | 'surprise', string>;
}

interface ChoicesProps {
  names: DressingRoomProps['names'];
  outfit: Outfit;
  onChange: (outfit: Outfit) => void;
}

function Colors({ names, outfit, onChange }: Readonly<ChoicesProps>) {
  const group = useId();
  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">{names.who}</legend>
      {WHO.map((who, segment) => (
        <label
          key={who}
          style={{ backgroundColor: WHEEL_COLORS[segment] }}
          className="size-11 cursor-pointer rounded-full border-4 border-[#111114] outline-2 outline-transparent has-checked:outline-white has-focus-visible:outline-offset-4"
        >
          <input
            type="radio"
            name={group}
            aria-label={who}
            checked={outfit.who === who}
            onChange={() => onChange({ ...outfit, who })}
            className="sr-only"
          />
        </label>
      ))}
    </fieldset>
  );
}

interface RackProps<Which extends Rack> extends ChoicesProps {
  rack: Which;
}

function OnRack<Which extends Rack>(props: Readonly<RackProps<Which>>) {
  const { rack, names, outfit, onChange } = props;
  return (
    <Pick
      name={names[rack]}
      names={names}
      shelves={CHOICES[rack]}
      value={outfit[rack]}
      onPick={(picked) => onChange({ ...outfit, [rack]: picked })}
    />
  );
}

function Choices(props: Readonly<ChoicesProps>) {
  const { names, outfit, onChange } = props;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Colors {...props} />
        <button
          type="button"
          onClick={() => onChange(another())}
          className="h-11 cursor-pointer rounded-full bg-white px-5 font-semibold text-black"
        >
          {names.surprise}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {RACKS.map((rack) => (
          <OnRack key={rack} rack={rack} {...props} />
        ))}
      </div>
      <pre dir="ltr">
        <code>{written(outfit)}</code>
      </pre>
    </>
  );
}

/** A Kromie that the reader dresses, and the code that draws it. */
export function DressingRoom({ label, caption, names }: Readonly<DressingRoomProps>) {
  const [outfit, setOutfit] = useState(FIRST);
  return (
    <Exhibit
      still="kromie-dressed"
      label={label}
      caption={caption}
      controls={<Choices names={names} outfit={outfit} onChange={setOutfit} />}
    >
      <LiveDressingRoom outfit={outfit} />
    </Exhibit>
  );
}
