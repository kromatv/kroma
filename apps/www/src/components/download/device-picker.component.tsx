import { DEVICE_FACES } from '#site/components/download/devices';
import { type DeviceId, FAMILIES, type FamilyId } from '#site/lib/download-devices';
import { m } from '#site/paraglide/messages';

export interface DevicePickerProps {
  family: FamilyId;
  selected: DeviceId;
  onSelect: (device: DeviceId) => void;
  /** The id of what the choice changes. */
  controls: string;
}

/** The devices of one family, by the name on them. */
export function DevicePicker({
  family,
  selected,
  onSelect,
  controls,
}: Readonly<DevicePickerProps>) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
      <legend className="sr-only">{m.download_device_label()}</legend>
      {FAMILIES[family].map((id: DeviceId) => {
        const { icon: Icon, name, isLogoOnly } = DEVICE_FACES[id];
        const isSelected = selected === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isSelected}
            aria-controls={controls}
            onClick={() => onSelect(id)}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2 text-[0.95rem] font-semibold transition-colors duration-200 ${isSelected ? 'bg-text text-bg' : 'bg-white/[0.07] text-muted hover:text-text'}`}
          >
            <Icon size={20} aria-hidden />
            <span className={isLogoOnly ? 'sr-only' : undefined}>{name()}</span>
          </button>
        );
      })}
    </fieldset>
  );
}
