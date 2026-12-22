import {
  IconArrowRight,
  IconBrowser,
  IconCheck,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDeviceTablet,
  IconDeviceTv,
  type TablerIcon,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import spring from '#site/assets/plus/spring.webp?url';
import { Container } from '#site/components/container.component';
import { Band } from '#site/components/plus/spectrum-heading.component';
import { m } from '#site/paraglide/messages';

const NETWORKS = [
  m.plus_moment_router_carrier,
  m.plus_moment_router_mobile,
  m.plus_moment_router_shared,
];

const PEOPLE = [
  { letter: 'L', color: '#F2685C' },
  { letter: 'N', color: '#F4B642' },
  { letter: 'A', color: '#5FBF8F' },
  { letter: 'S', color: '#4F9DE0' },
  { letter: 'M', color: '#A855F7' },
];

const SCREENS: readonly TablerIcon[] = [
  IconDeviceMobile,
  IconDeviceTablet,
  IconBrowser,
  IconDeviceDesktop,
  IconDeviceTv,
];

interface TileProps {
  title: string;
  body: string;
  className?: string;
  measure?: string;
  children: ReactNode;
}

function Tile({ title, body, className = '', measure = '', children }: Readonly<TileProps>) {
  return (
    <article className={`plus-tile plus-reveal flex flex-col ${className}`}>
      <div className={`relative z-10 p-7 sm:p-8 ${measure}`}>
        <h3 className="text-balance font-display text-2xl font-bold leading-tight text-text">
          {title}
        </h3>
        <p className="mt-3 max-w-[22rem] text-pretty leading-relaxed text-muted">{body}</p>
      </div>
      <div aria-hidden className="mt-auto">
        {children}
      </div>
    </article>
  );
}

function FullQuality() {
  return (
    <Tile
      title={m.plus_moment_quality_title()}
      body={m.plus_moment_quality_body()}
      className="min-h-[31rem] sm:min-h-[26rem] lg:col-span-4"
      measure="sm:max-w-[54%]"
    >
      <img
        src={spring}
        alt=""
        loading="lazy"
        className="absolute bottom-0 end-0 h-[68%] w-full object-cover object-[50%_20%] [mask-image:linear-gradient(to_top,black_55%,transparent)] sm:h-full sm:w-[62%] sm:[mask-image:linear-gradient(to_left,black_55%,transparent)] rtl:-scale-x-100"
      />
      <p className="absolute bottom-7 end-7 flex gap-2 font-sans text-xs font-bold text-white">
        {['4K', 'HDR', 'HEVC', '5.1'].map((format) => (
          <span
            key={format}
            className="rounded-lg border border-white/20 bg-black/55 px-2.5 py-1.5 backdrop-blur-md"
          >
            {format}
          </span>
        ))}
      </p>
    </Tile>
  );
}

function AnyRouter() {
  return (
    <Tile
      title={m.plus_moment_router_title()}
      body={m.plus_moment_router_body()}
      className="lg:col-span-2"
    >
      <ul className="flex flex-col gap-2 px-7 pb-8 sm:px-8">
        {NETWORKS.map((network) => (
          <li
            key={network()}
            className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.05] px-4 py-3 text-sm font-medium text-text"
          >
            {network()}
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#5fbf8f] text-black">
              <IconCheck size={15} stroke={3} />
            </span>
          </li>
        ))}
      </ul>
    </Tile>
  );
}

function Everyone() {
  return (
    <Tile
      title={m.plus_moment_share_title()}
      body={m.plus_moment_share_body()}
      className="lg:col-span-2"
    >
      <div className="flex px-7 pb-8 sm:px-8">
        {PEOPLE.map(({ letter, color }) => (
          <span
            key={letter}
            style={{ backgroundColor: color }}
            className="-me-2.5 flex size-14 items-center justify-center rounded-2xl font-display text-xl font-extrabold text-black/80 ring-4 ring-[#111114]"
          >
            {letter}
          </span>
        ))}
      </div>
    </Tile>
  );
}

function Direct() {
  return (
    <Tile
      title={m.plus_moment_direct_title()}
      body={m.plus_moment_direct_body()}
      className="lg:col-span-2"
    >
      <div className="flex items-center gap-3 px-7 pb-8 text-muted sm:px-8">
        <IconDeviceMobile size={30} stroke={1.5} />
        <span className="bg-spectrum h-1 flex-1 rounded-full" />
        <IconArrowRight size={22} stroke={2} className="rtl:-scale-x-100" />
        <IconDeviceDesktop size={34} stroke={1.5} />
      </div>
    </Tile>
  );
}

function EveryScreen() {
  return (
    <Tile
      title={m.plus_moment_screens_title()}
      body={m.plus_moment_screens_body()}
      className="lg:col-span-2"
    >
      <div className="flex items-end justify-between gap-2 px-7 pb-8 text-text sm:px-8">
        {SCREENS.map((Icon, at) => (
          <Icon key={Icon.displayName} size={30 + at * 5} stroke={1.3} />
        ))}
      </div>
    </Tile>
  );
}

/** What the licence changes for the person who watches. */
export function PlusMoments() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Band
          eyebrow={m.plus_moments_eyebrow()}
          heading={m.plus_moments_heading()}
          lead={m.plus_moments_lead()}
        />
        <div className="mt-14 grid gap-4 lg:grid-cols-6">
          <FullQuality />
          <AnyRouter />
          <Everyone />
          <Direct />
          <EveryScreen />
        </div>
      </Container>
    </section>
  );
}
