import {
  IconDevices,
  IconLock,
  IconServer2,
  IconTopologyStar3,
  type TablerIcon,
} from '@tabler/icons-react';
import { m } from '#site/paraglide/messages';

const NODES: readonly { id: string; Icon: TablerIcon; label: () => string; at: string }[] = [
  { id: 'devices', Icon: IconDevices, label: m.plus_map_devices, at: 'start-[2%] top-[14%]' },
  { id: 'server', Icon: IconServer2, label: m.plus_map_server, at: 'end-[2%] top-[14%]' },
  {
    id: 'relay',
    Icon: IconTopologyStar3,
    label: m.plus_map_relay,
    at: 'inset-x-0 mx-auto top-[62%]',
  },
];

const LOCKS = ['inset-x-0 mx-auto top-[20%]', 'start-[27%] top-[57%]', 'end-[27%] top-[57%]'];

function Lock({ at }: Readonly<{ at: string }>) {
  return (
    <span
      className={`absolute flex size-8 items-center justify-center rounded-full border border-border-strong bg-surface-1 text-accent-text ${at}`}
    >
      <IconLock size={16} stroke={2} />
    </span>
  );
}

export function PlusMap() {
  return (
    <div className="surface-hairline relative mx-auto aspect-[4/3] w-full max-w-md rounded-[2rem] border border-border-strong bg-surface-1 shadow-card">
      <svg viewBox="0 0 400 300" className="absolute inset-0 size-full" fill="none" aria-hidden>
        <path d="M80 76H320" className="stroke-accent" strokeWidth={3} />
        <path
          d="M72 124C84 196 128 222 172 222M328 124C316 196 272 222 228 222"
          className="stroke-dim"
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray="1 8"
        />
      </svg>
      {NODES.map(({ id, Icon, label, at }) => (
        <div key={id} className={`absolute flex w-32 flex-col items-center gap-2 ${at}`}>
          <span className="flex size-14 items-center justify-center rounded-2xl border border-border-strong bg-bg text-accent-text">
            <Icon size={26} stroke={1.6} aria-hidden />
          </span>
          <span className="text-center text-xs font-semibold text-muted">{label()}</span>
        </div>
      ))}
      <div aria-hidden>
        {LOCKS.map((at) => (
          <Lock key={at} at={at} />
        ))}
      </div>
    </div>
  );
}
