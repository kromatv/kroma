import { IconDatabase, IconWorld } from '@tabler/icons-react';
import type { ComponentType, SVGProps } from 'react';
import { appWords } from '#site/lib/developers/example';

interface LineProps {
  Icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
  title: string;
  detail: string;
  isGone?: boolean;
}

function Line({ Icon, title, detail, isGone = false }: Readonly<LineProps>) {
  return (
    <li className={isGone ? 'dev-reach dev-reach-gone' : 'dev-reach'} aria-hidden={isGone}>
      <Icon size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 flex-none text-muted" />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted first-letter:uppercase">{detail}</span>
      </span>
    </li>
  );
}

/** What KROMA tells whoever installs the example, before they do. */
export function ModuleReach({ isOnline }: Readonly<{ isOnline: boolean }>) {
  return (
    <div className="dev-store mt-5 p-5">
      <p className="font-display text-xl font-bold tracking-[-0.025em]">{appWords('canDo')}</p>
      <ul className="mt-4 grid gap-4">
        <Line Icon={IconDatabase} title={appWords('database')} detail={appWords('catalog')} />
        <Line
          Icon={IconWorld}
          title={appWords('internet')}
          detail={appWords('toSetting')}
          isGone={!isOnline}
        />
      </ul>
    </div>
  );
}
