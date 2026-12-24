import { Section } from '#site/components/section.component';
import { guide } from '#site/lib/developers/guides';
import { m } from '#site/paraglide/messages';

const ABILITIES = [
  { code: 'defineModule', name: m.dev_can_page, says: m.dev_can_page_body, file: 'frontend.md' },
  { code: 'title.actions', name: m.dev_can_menu, says: m.dev_can_menu_body, file: 'actions.md' },
  { code: 'home-row', name: m.dev_can_row, says: m.dev_can_row_body, file: 'home-rows.md' },
  { code: 'config', name: m.dev_can_settings, says: m.dev_can_settings_body, file: 'settings.md' },
  {
    code: 'ctx.notify',
    name: m.dev_can_notice,
    says: m.dev_can_notice_body,
    file: 'notifications.md',
  },
  { code: 'Jobs', name: m.dev_can_task, says: m.dev_can_task_body, file: 'jobs-and-events.md' },
  { code: 'Events', name: m.dev_can_event, says: m.dev_can_event_body, file: 'jobs-and-events.md' },
  { code: 'ctx.store', name: m.dev_can_store, says: m.dev_can_store_body, file: 'storage.md' },
  { code: 'ctx.db', name: m.dev_can_library, says: m.dev_can_library_body, file: 'storage.md' },
  { code: 'Fetch', name: m.dev_can_fetch, says: m.dev_can_fetch_body, file: 'reference.md' },
  { code: 'contributes', name: m.dev_can_answer, says: m.dev_can_answer_body, file: 'points.md' },
  { code: 'definesPoints', name: m.dev_can_door, says: m.dev_can_door_body, file: 'points.md' },
] as const;

type Ability = (typeof ABILITIES)[number];

function Row({ code, name, says, file }: Readonly<Ability>) {
  return (
    <li className="border-t border-border">
      <a
        href={guide(file)}
        target="_blank"
        rel="noreferrer noopener"
        className="group block h-full py-6"
      >
        <span className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <span className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">
            {name()}
          </span>
          <code dir="ltr" className="font-mono text-[0.875rem] text-muted">
            {code}
          </code>
        </span>
        <span className="mt-1.5 block text-pretty leading-relaxed text-muted">{says()}</span>
      </a>
    </li>
  );
}

/** Everything a module can add to KROMA, each with its word in the code. */
export function Abilities() {
  return (
    <Section title={m.dev_can_title()} lead={m.dev_can_lead()}>
      <ul className="grid gap-x-20 lg:grid-cols-2">
        {ABILITIES.map((ability) => (
          <Row key={ability.code} {...ability} />
        ))}
      </ul>
    </Section>
  );
}
