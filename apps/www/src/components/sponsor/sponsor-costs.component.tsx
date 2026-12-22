import { Section } from '#site/components/section.component';
import { m } from '#site/paraglide/messages';

const COSTS = [
  { id: 'apple', title: m.sponsor_cost_apple_title, sub: m.sponsor_cost_apple_sub },
  { id: 'relays', title: m.sponsor_cost_relays_title, sub: m.sponsor_cost_relays_sub },
  { id: 'devices', title: m.sponsor_cost_devices_title, sub: m.sponsor_cost_devices_sub },
  { id: 'time', title: m.sponsor_cost_time_title, sub: m.sponsor_cost_time_sub },
] as const;

export function SponsorCosts() {
  return (
    <Section title={m.sponsor_costs_heading()}>
      <dl>
        {COSTS.map(({ id, title, sub }) => (
          <div
            key={id}
            className="grid gap-x-20 gap-y-1 border-t border-border py-6 last:border-b lg:grid-cols-2"
          >
            <dt className="font-display text-2xl font-bold tracking-[-0.025em]">{title()}</dt>
            <dd className="text-pretty text-lg leading-relaxed text-muted">{sub()}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
