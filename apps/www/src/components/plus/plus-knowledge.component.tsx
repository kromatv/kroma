import { IconEye, IconEyeOff, type TablerIcon } from '@tabler/icons-react';
import { L } from '#site/components/localized-link';
import { Container } from '#site/components/container.component';
import { BandHeading } from '#site/components/home/heading.component';
import { m } from '#site/paraglide/messages';

const SIDES: readonly {
  id: string;
  Icon: TablerIcon;
  title: () => string;
  items: readonly (() => string)[];
}[] = [
  {
    id: 'seen',
    Icon: IconEye,
    title: m.plus_know_seen_title,
    items: [m.plus_know_seen_volume, m.plus_know_seen_accounts, m.plus_know_seen_address],
  },
  {
    id: 'never',
    Icon: IconEyeOff,
    title: m.plus_know_never_title,
    items: [m.plus_know_never_watched, m.plus_know_never_names, m.plus_know_never_library],
  },
];

function Sides() {
  return (
    <div className="grid gap-8 sm:grid-cols-2">
      {SIDES.map(({ id, Icon, title, items }) => (
        <div key={id}>
          <h3 className="flex items-center gap-2.5 font-display text-base font-bold text-text">
            <Icon size={20} stroke={1.75} aria-hidden className="shrink-0 text-accent-text" />
            {title()}
          </h3>
          <ul className="mt-4 flex flex-col gap-3 border-t border-border pt-4 text-sm leading-relaxed text-muted">
            {items.map((item) => (
              <li key={item()}>{item()}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function PlusKnowledge() {
  return (
    <section className="py-8 sm:py-10">
      <Container>
        <div className="surface-hairline relative overflow-hidden rounded-3xl border border-border-strong bg-surface-1 p-8 sm:p-12">
          <div className="glow-amber pointer-events-none absolute inset-x-0 -top-24 h-56" />
          <div className="relative grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <BandHeading eyebrow={m.plus_know_eyebrow()} heading={m.plus_know_heading()} />
              <p className="mt-4 text-pretty leading-relaxed text-muted">{m.plus_know_lead()}</p>
              <L
                to="/privacy"
                className="mt-5 inline-block text-sm font-semibold text-accent-text hover:underline"
              >
                {m.privacy_title()}
              </L>
            </div>
            <Sides />
          </div>
        </div>
      </Container>
    </section>
  );
}
