import { FAMILY_NAMES } from '#site/components/download/devices';
import { FAMILY_IDS, type FamilyId } from '#site/lib/download-devices';
import { m } from '#site/paraglide/messages';

export interface FamilyTabsProps {
  selected: FamilyId;
  onSelect: (family: FamilyId) => void;
  /** The id of what the choice changes. */
  controls: string;
}

/** The four kinds of things that KROMA installs on, by name. */
export function FamilyTabs({ selected, onSelect, controls }: Readonly<FamilyTabsProps>) {
  return (
    <fieldset className="family-tabs">
      <legend className="sr-only">{m.download_family_label()}</legend>
      {FAMILY_IDS.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={selected === id}
          aria-controls={controls}
          onClick={() => onSelect(id)}
          className="family-tab"
        >
          {FAMILY_NAMES[id]()}
        </button>
      ))}
    </fieldset>
  );
}
