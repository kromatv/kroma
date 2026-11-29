import {
  IconBrandApple,
  IconClockHour4,
  IconDeviceTv,
  IconServer2,
  type TablerIcon,
} from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { BandHeading } from '#site/components/home/heading.component';
import { m } from '#site/paraglide/messages';

const COSTS: readonly {
  id: string;
  Icon: TablerIcon;
  title: () => string;
  sub: () => string;
}[] = [
  {
    id: 'apple',
    Icon: IconBrandApple,
    title: m.sponsor_cost_apple_title,
    sub: m.sponsor_cost_apple_sub,
  },
  {
    id: 'relays',
    Icon: IconServer2,
    title: m.sponsor_cost_relays_title,
    sub: m.sponsor_cost_relays_sub,
  },
  {
    id: 'devices',
    Icon: IconDeviceTv,
    title: m.sponsor_cost_devices_title,
    sub: m.sponsor_cost_devices_sub,
  },
  {
    id: 'time',
    Icon: IconClockHour4,
    title: m.sponsor_cost_time_title,
    sub: m.sponsor_cost_time_sub,
  },
];

function CostList() {
  return (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2">
      {COSTS.map(({ id, Icon, title, sub }) => (
        <div key={id} className="flex items-start gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
            <Icon size={20} stroke={1.75} aria-hidden />
          </span>
          <div>
            <dt className="font-display text-base font-bold text-text">{title()}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-muted">{sub()}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

export function SponsorCosts() {
  return (
    <section className="py-8 sm:py-10">
      <Container>
        <div className="surface-hairline relative overflow-hidden rounded-3xl border border-border-strong bg-surface-1 p-8 sm:p-12">
          <div className="glow-amber pointer-events-none absolute inset-x-0 -top-24 h-56" />
          <div className="relative grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <BandHeading
                eyebrow={m.sponsor_costs_eyebrow()}
                heading={m.sponsor_costs_heading()}
              />
              <p className="mt-4 text-pretty leading-relaxed text-muted">
                {m.sponsor_costs_lead()}
              </p>
            </div>
            <CostList />
          </div>
        </div>
      </Container>
    </section>
  );
}
