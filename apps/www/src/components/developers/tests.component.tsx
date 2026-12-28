import { useId, useState } from 'react';
import { CodeRows } from '#site/components/developers/code-rows.component';
import { Printout } from '#site/components/developers/printout.component';
import { SourceWindow } from '#site/components/developers/source-window.component';
import { TabList } from '#site/components/developers/tab-list.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { PanelTitle } from '#site/components/title.component';
import { OUTPUTS } from '#site/lib/developers/outputs';
import { sourceOf } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

const TESTS = {
  route: {
    label: m.dev_test_route,
    says: m.dev_test_route_body,
    source: () =>
      sourceOf('server/src/tests.rs', 'async fn a_kept_film_is_listed_with_who_kept_it'),
    command: 'bun run kroma test',
    prints: OUTPUTS.tests,
  },
  server: {
    label: m.dev_test_server,
    says: m.dev_test_server_body,
    source: () => sourceOf('server/src/tests.rs', 'async fn the_webhook_hears'),
    command: 'bun run kroma test webhook',
    prints: OUTPUTS.allowed,
  },
  event: {
    label: m.dev_test_event,
    says: m.dev_test_event_body,
    source: () => sourceOf('server/src/tests.rs', 'async fn a_film_leaves_the_list'),
    command: 'bun run kroma test watched',
    prints: OUTPUTS.watched,
  },
  audit: {
    label: m.dev_test_audit,
    says: m.dev_test_audit_body,
    source: () => sourceOf('server/src/lib.rs', 'impl Module for Tonight'),
    command: 'bun run kroma audit',
    prints: OUTPUTS.audit,
  },
} as const;

type TestId = keyof typeof TESTS;

const IDS = ['route', 'server', 'event', 'audit'] as const satisfies readonly TestId[];

const KIT = [
  { code: '.signed_in(user)', says: m.dev_test_signed },
  { code: '.anonymous()', says: m.dev_test_anonymous },
  { code: '.with_settings(json)', says: m.dev_test_settings },
  { code: '.with_core_rows("items", json)', says: m.dev_test_rows },
  { code: '.run_job("tonight.pick")', says: m.dev_test_job },
  { code: '.emit("viewing.ended", json)', says: m.dev_test_emit },
  { code: 'FakeUpstream::new()', says: m.dev_test_upstream },
  { code: '.host().notifications()', says: m.dev_test_notices },
] as const;

function Kit() {
  return (
    <div className="mt-20">
      <PanelTitle className="mb-6">{m.dev_test_kit()}</PanelTitle>
      <CodeRows rows={KIT.map(({ code, says }) => ({ code, says: says() }))} />
      <p className="mt-8 max-w-[42rem] text-pretty text-lg leading-relaxed text-muted">
        <Rich>{m.dev_test_ci()}</Rich>
      </p>
    </div>
  );
}

/** The tests of the example, what they print, and what a test can call. */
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
      <Kit />
    </Section>
  );
}
