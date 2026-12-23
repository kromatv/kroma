import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { m } from '#site/paraglide/messages';

const POINTS = [
  { id: 'file', title: m.modules_what_1_title, body: m.modules_what_1_body },
  { id: 'needs', title: m.modules_what_2_title, body: m.modules_what_2_body },
  { id: 'version', title: m.modules_what_3_title, body: m.modules_what_3_body },
  { id: 'catalogs', title: m.modules_registry_title, body: m.modules_registry_body },
] as const;

export function HowItWorks() {
  return (
    <Section title={m.modules_what_title()} lead={m.modules_what_lead()}>
      <dl className="grid gap-x-20 gap-y-12 sm:grid-cols-2">
        {POINTS.map(({ id, title, body }) => (
          <div key={id}>
            <dt className="font-display text-2xl font-bold tracking-[-0.025em]">{title()}</dt>
            <dd className="mt-3 text-pretty leading-relaxed text-muted">{body()}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-16 max-w-2xl text-pretty text-xl leading-relaxed text-muted">
        <Rich to="/developers">{m.modules_make()}</Rich>
      </p>
    </Section>
  );
}
