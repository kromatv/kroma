import { NoAnswer } from '#mobile/components/no-answer.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import type { Lookup } from '#mobile/lib/offline/answer';

/** A page whose lookup has not answered yet, or failed, or that the phone kept
 *  nothing of with the server out of reach: a way back, then what the screen
 *  has instead. `message` replaces the server's generic failure line. */
export function UnansweredPage({
  lookup,
  title,
  message,
}: Readonly<{ lookup: Lookup; title?: string; message?: string }>) {
  return (
    <Screen padded={false}>
      <PageHeader title={title} />
      <NoAnswer lookups={[lookup]} message={message} />
    </Screen>
  );
}
