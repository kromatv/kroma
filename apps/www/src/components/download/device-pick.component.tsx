import { IconChevronDown } from '@tabler/icons-react';
import { m } from '#site/paraglide/messages';

export type Device = 'macos' | 'windows' | 'linux' | 'tv' | 'mobile' | 'nas';

export interface DevicePickProps {
  devices: readonly { id: Device; title: string }[];
  selected: Device;
  onChoose: (device: Device) => void;
}

function Select({ devices, selected, onChoose }: Readonly<DevicePickProps>) {
  return (
    <div className="relative sm:hidden">
      <select
        aria-label={m.download_device_label()}
        value={selected}
        onChange={(event) => {
          const device = devices.find(({ id }) => id === event.target.value);
          if (device) {
            onChoose(device.id);
          }
        }}
        className="w-full appearance-none rounded-2xl bg-surface-1 py-4 ps-5 pe-12 font-display text-xl font-bold"
      >
        {devices.map(({ id, title }) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </select>
      <IconChevronDown
        size={20}
        stroke={1.75}
        aria-hidden
        className="pointer-events-none absolute end-5 top-1/2 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

/** Every device KROMA installs on, by name: a list on a wide screen, a menu on a phone. */
export function DevicePick(props: Readonly<DevicePickProps>) {
  const { devices, selected, onChoose } = props;
  return (
    <>
      <Select {...props} />
      <fieldset className="m-0 hidden min-w-0 flex-wrap gap-x-8 gap-y-1 border-0 p-0 sm:flex lg:flex-col lg:pt-8">
        <legend className="sr-only">{m.download_device_label()}</legend>
        {devices.map(({ id, title }) => (
          <button
            key={id}
            type="button"
            aria-pressed={selected === id}
            aria-controls="download-platforms"
            onClick={() => onChoose(id)}
            className={`py-1.5 text-start font-display text-2xl font-bold leading-tight tracking-[-0.03em] transition-colors lg:text-[1.75rem] ${selected === id ? 'text-text' : 'text-dim hover:text-muted'}`}
          >
            {title}
          </button>
        ))}
      </fieldset>
    </>
  );
}
