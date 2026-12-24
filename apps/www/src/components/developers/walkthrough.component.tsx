import { useId, useRef, useState } from 'react';
import { TabList } from '#site/components/developers/tab-list.component';
import { WalkPanel } from '#site/components/developers/walk-panel.component';
import type { Walk } from '#site/lib/developers/walk';

export interface WalkthroughProps {
  /** What the pieces are about, for a reader who does not see them. */
  label: string;
  walks: readonly Walk[];
  /** Whether they are steps, which are numbered. */
  isOrdered?: boolean;
}

const nameOf = ({ id, label }: Walk) => ({ id, label: label() });

const stepOf = ({ id, label }: Walk, index: number) => ({ id, label: `${index + 1}. ${label()}` });

/** Pieces of code to go through, one at a time, each explained line by line. */
export function Walkthrough({ label, walks, isOrdered = false }: Readonly<WalkthroughProps>) {
  const [chosen, setChosen] = useState(walks[0]?.id);
  const panel = useId();
  const target = useRef<HTMLDivElement>(null);
  const at = walks.findIndex(({ id }) => id === chosen);
  const walk = walks[at];
  if (!walk) {
    return null;
  }
  const goOn = (id: string) => {
    setChosen(id);
    target.current?.querySelector<HTMLElement>(`[data-tab="${id}"]`)?.focus();
  };
  return (
    <div ref={target} className="dev-walkthrough">
      <TabList
        label={label}
        choices={walks.map(isOrdered ? stepOf : nameOf)}
        value={walk.id}
        onChange={setChosen}
        controls={panel}
      />
      <div id={panel} role="tabpanel">
        <WalkPanel key={walk.id} walk={walk} next={walks[at + 1]} onNext={goOn} />
      </div>
    </div>
  );
}
