import { Column } from '@kromatv/ui/kit/atoms/box';
import { PageHeader } from '@kromatv/ui/kit/molecules/page-header';
import { LinguaPage } from '#site/components/lingua-page.component';
import { MessageList } from '#site/components/message-list.component';
import { SendBar } from '#site/components/send-bar.component';
import { SignInPrompt } from '#site/components/sign-in-prompt.component';
import { Trail } from '#site/components/trail.component';
import { completion } from '#site/lib/completion';
import { counted } from '#site/lib/counted';
import { groupRows, translatedCount } from '#site/lib/row-filter';
import { useLanguageWork } from '#site/lib/use-language-work.hook';
import type { NamespaceView } from '#site/lib/views';

function Heading({ view }: Readonly<{ view: NamespaceView }>) {
  const { language } = view.locale;
  const { percent } = completion({ done: translatedCount(view.rows), total: view.rows.length });
  const messages = counted(groupRows(view.rows).length, 'message');
  return (
    <Column gap={12}>
      <Trail project={view.project.id} language={language} section={view.file} />
      <PageHeader.Root>
        <PageHeader.Title>{view.file}</PageHeader.Title>
        <PageHeader.Subtitle>{`${language.name} · ${messages} · ${percent}% translated`}</PageHeader.Subtitle>
      </PageHeader.Root>
    </Column>
  );
}

/** One section of a language, every message of it to read, and for a signed-in viewer to write and send. */
export function EditorPage({ view }: Readonly<{ view: NamespaceView }>) {
  const { work, act } = useLanguageWork(view);
  return (
    <LinguaPage>
      <Heading view={view} />
      {view.viewer ? null : <SignInPrompt />}
      <MessageList key={`${view.locale.language.tag}/${view.file}`} view={view} />
      {view.viewer ? <SendBar work={work} act={act} /> : null}
    </LinguaPage>
  );
}
