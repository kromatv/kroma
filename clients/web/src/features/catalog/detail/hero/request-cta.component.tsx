import { RequestStatusChip } from '@kromatv/admin';
import { useT } from '@kromatv/ui';
import { MainAction } from '#web/features/catalog/detail/hero/main-action.component';
import type { TitleView } from '#web/shared/lib/catalog/title-view';

/** What stands in for Play while a title is not on disk: where its request is,
 * or the button that asks for it. A denied request can be made again. */
export function RequestCta({
  view,
  busy,
  onRequest,
}: Readonly<{ view: TitleView; busy: boolean; onRequest: () => void }>) {
  const t = useT();
  if (view.requestStatus && view.requestStatus !== 'denied') {
    return (
      <RequestStatusChip
        status={view.requestStatus}
        variant="hero"
        progress={view.requestProgress}
      />
    );
  }
  if (!view.canRequest) {
    return null;
  }
  return (
    <MainAction
      icon="plus"
      label={t(view.kind === 'show' ? 'discover.requestShow' : 'discover.request')}
      onPress={onRequest}
      loading={busy}
    />
  );
}
