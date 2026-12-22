import { IconCheck } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import spring from '#site/assets/plus/spring.webp?url';
import { Container } from '#site/components/container.component';
import { Band } from '#site/components/plus/plus-band.component';
import { PlusColumns } from '#site/components/plus/plus-columns.component';
import { m } from '#site/paraglide/messages';

const NETWORKS = [
  m.plus_moment_router_carrier,
  m.plus_moment_router_mobile,
  m.plus_moment_router_shared,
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
            <IconCheck size={18} stroke={2.6} className="shrink-0" />
          </li>
        ))}
      </ul>
    </Tile>
  );
}

/** What the licence changes for the person who watches. */
export function PlusMoments() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Band heading={m.plus_moments_heading()} lead={m.plus_moments_lead()} />
        <div className="mt-14 grid gap-4 lg:grid-cols-6">
          <FullQuality />
          <AnyRouter />
        </div>
        <PlusColumns
          columns={[
            { id: 'share', title: m.plus_moment_share_title(), body: m.plus_moment_share_body() },
            {
              id: 'direct',
              title: m.plus_moment_direct_title(),
              body: m.plus_moment_direct_body(),
            },
            {
              id: 'screens',
              title: m.plus_moment_screens_title(),
              body: m.plus_moment_screens_body(),
            },
          ]}
        />
      </Container>
    </section>
  );
}
