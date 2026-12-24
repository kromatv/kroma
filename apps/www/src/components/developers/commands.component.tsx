import { site } from '@kromatv/site-meta';
import { type CodeRow, CodeRows } from '#site/components/developers/code-rows.component';
import { LinkRows } from '#site/components/link-rows.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { PanelTitle } from '#site/components/title.component';
import { guide } from '#site/lib/developers/guides';
import { plainRich } from '#site/lib/rich';
import { m } from '#site/paraglide/messages';

const COMMANDS = [
  { code: 'kroma create', says: m.dev_command_create },
  { code: 'kroma dev', says: m.dev_command_dev },
  { code: 'kroma test', says: m.dev_command_test },
  { code: 'kroma check', says: m.dev_command_check },
  { code: 'kroma audit', says: m.dev_command_audit },
  { code: 'kroma i18n', says: m.dev_command_i18n },
  { code: 'kroma build', says: m.dev_command_build },
  { code: 'kroma login', says: m.dev_command_login },
  { code: 'kroma install', says: m.dev_command_install },
  { code: 'kroma publish', says: m.dev_command_publish },
] as const;

const CONTEXT = [
  { code: 'ctx.store()', says: m.dev_ref_store },
  { code: 'ctx.db()', says: m.dev_ref_db },
  { code: 'ctx.settings()', says: m.dev_ref_settings },
  { code: 'ctx.notify(…)', says: m.dev_ref_notify },
  { code: 'ctx.publish(…)', says: m.dev_ref_publish },
] as const;

const EVENTS = [
  { code: 'viewing.started', says: m.dev_ev_started },
  { code: 'viewing.paused', says: m.dev_ev_paused },
  { code: 'viewing.resumed', says: m.dev_ev_resumed },
  { code: 'viewing.credits', says: m.dev_ev_credits },
  { code: 'viewing.ended', says: m.dev_ev_ended },
  { code: 'viewing.stopped', says: m.dev_ev_stopped },
  { code: 'item.updated', says: m.dev_ev_item },
  { code: 'scan.completed', says: m.dev_ev_scan },
  { code: 'request.updated', says: m.dev_ev_request },
] as const;

const more = () => [
  {
    href: guide('first-module.md'),
    title: m.dev_more_first(),
    description: m.dev_more_first_body(),
  },
  {
    href: guide('reference.md'),
    title: m.dev_more_manifest(),
    description: plainRich(m.dev_more_manifest_body()),
  },
  { href: site.uiUrl, title: m.dev_more_kit(), description: m.dev_more_kit_body() },
];

const rowsOf = (rows: readonly { code: string; says: () => string }[]): CodeRow[] =>
  rows.map(({ code, says }) => ({ code, says: says() }));

/** Every command, what the code reaches, what it can hear, and where to read more. */
export function Commands() {
  return (
    <Section id="commands" title={m.dev_ref_title()} lead={<Rich>{m.dev_commands_lead()}</Rich>}>
      <CodeRows rows={rowsOf(COMMANDS)} />
      <div className="mt-20 grid gap-x-20 gap-y-14 lg:grid-cols-2">
        <div>
          <PanelTitle className="mb-6">{m.dev_ref_ctx()}</PanelTitle>
          <CodeRows rows={rowsOf(CONTEXT)} isNarrow />
        </div>
        <div>
          <PanelTitle className="mb-6">{m.dev_ref_events()}</PanelTitle>
          <CodeRows rows={rowsOf(EVENTS)} isNarrow />
        </div>
      </div>
      <div className="mt-20">
        <LinkRows rows={more()} />
      </div>
    </Section>
  );
}
