import { useId, useState } from 'react';
import { Printout } from '#site/components/developers/printout.component';
import { SourceWindow } from '#site/components/developers/source-window.component';
import { TabList } from '#site/components/developers/tab-list.component';
import { Section } from '#site/components/section.component';
import { OUTPUTS } from '#site/lib/developers/outputs';
import { sourceOf } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

const TESTS = {
  route: {
    label: m.dev_test_route,
    says: m.dev_test_route_body,
    source: () =>
      sourceOf('server/src/tests.rs', 'async fn a_kept_film_is_listed_with_who_kept_it'),
    command: 'cargo test',
    prints: OUTPUTS.tests,
  },
  server: {
    label: m.dev_test_server,
    says: m.dev_test_server_body,
    source: () => sourceOf('server/src/tests.rs', 'async fn the_webhook_hears'),
    command: 'cargo test webhook',
    prints: OUTPUTS.allowed,
  },
  audit: {
    label: m.dev_test_audit,
    says: m.dev_test_audit_body,
    source: () => sourceOf('server/src/lib.rs', 'impl Module for Tonight'),
    command: 'bunx kroma audit',
    prints: OUTPUTS.audit,
  },
} as const;

type TestId = keyof typeof TESTS;

const IDS = ['route', 'server', 'audit'] as const satisfies readonly TestId[];

/** The tests of the example, and what they print. */
export function Tests() {
  const [chosen, setChosen] = useState<TestId>('route');
  const panel = useId();
  const { says, source, command, prints } = TESTS[chosen];
  return (
    <Section id="test" title={m.dev_test_title()} lead={m.dev_test_lead()}>
      <TabList
        label={m.dev_test_title()}
        choices={IDS.map((id) => ({ id, label: TESTS[id].label() }))}
        value={chosen}
        onChange={setChosen}
        controls={panel}
      />
      <div id={panel} role="tabpanel">
        <p className="mt-6 max-w-[42rem] text-pretty text-lg leading-relaxed text-muted">
          {says()}
        </p>
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
          <SourceWindow key={chosen} sources={[source()]} />
          <Printout title={m.dev_start_window()} command={command} lines={prints} />
        </div>
      </div>
    </Section>
  );
}
